import { hasCachedSubcategories, isAbortError, searchSubcategories } from '../models/subcategorias.js';

export function createDebouncedSearch({ delay = 300, onSearch, onError }) {
  let timerId = null;
  let controller = null;

  const cancel = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (controller) {
      controller.abort();
      controller = null;
    }
  };

  const run = (query) => {
    cancel();
    timerId = setTimeout(async () => {
      timerId = null;
      const currentController = new AbortController();
      controller = currentController;
      try {
        await onSearch(query, currentController.signal);
      } catch (error) {
        if (currentController.signal.aborted || isAbortError(error)) return;
        onError?.(error);
      } finally {
        if (controller === currentController) controller = null;
      }
    }, delay);
  };

  return { run, cancel };
}

export function bindSubcategoryAutocomplete(
  input,
  resultsContainer,
  { role = 'ADMIN', getCategory, delay = 150, minLength = 1 } = {},
) {
  if (!input || !resultsContainer) {
    return { close: () => {}, destroy: () => {} };
  }

  let activeIndex = -1;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  if (resultsContainer.id) {
    input.setAttribute('aria-controls', resultsContainer.id);
  }

  const getOptions = () => [...resultsContainer.querySelectorAll('[role="option"]')];

  const setActive = (nextIndex) => {
    const options = getOptions();
    if (!options.length) {
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    activeIndex = ((nextIndex % options.length) + options.length) % options.length;
    options.forEach((option, index) => {
      const active = index === activeIndex;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-selected', String(active));
      if (active && option.id) input.setAttribute('aria-activedescendant', option.id);
    });
  };

  const close = () => {
    activeIndex = -1;
    resultsContainer.replaceChildren();
    resultsContainer.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };

  const selectValue = (value) => {
    input.value = value;
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const renderSuggestions = (query, { suggestions, hasExactMatch }) => {
    const fragment = document.createDocumentFragment();
    const baseId = resultsContainer.id || 'subcat';

    suggestions.forEach((item, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `${baseId}-opt-${index}`;
      button.className = 'search-result';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', 'false');

      const title = document.createElement('span');
      title.textContent = item.name;
      button.appendChild(title);

      if (item.category) {
        const meta = document.createElement('span');
        meta.className = 'search-result-meta';
        meta.textContent = item.category;
        button.appendChild(meta);
      }

      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        selectValue(item.name);
      });
      fragment.appendChild(button);
    });

    if (query && !hasExactMatch) {
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.id = `${baseId}-opt-create`;
      createBtn.className = 'search-result search-result-create';
      createBtn.setAttribute('role', 'option');
      createBtn.setAttribute('aria-selected', 'false');
      createBtn.textContent = `Crear nueva subcategoría: “${query}”`;
      createBtn.addEventListener('mousedown', (event) => {
        event.preventDefault();
        selectValue(query);
      });
      fragment.appendChild(createBtn);
    }

    if (!fragment.childNodes.length) {
      close();
      return;
    }

    resultsContainer.replaceChildren(fragment);
    resultsContainer.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    activeIndex = -1;
  };

  const renderLoading = () => {
    const status = document.createElement('div');
    status.className = 'search-status';
    status.setAttribute('role', 'status');
    status.textContent = 'Buscando sugerencias…';
    resultsContainer.replaceChildren(status);
    resultsContainer.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  const searcher = createDebouncedSearch({
    delay,
    onSearch: async (query, signal) => {
      if (!hasCachedSubcategories(role)) renderLoading();
      const result = await searchSubcategories(query, {
        signal,
        role,
        category: getCategory?.() || '',
      });
      if (signal.aborted || input.value.trim() !== query) return;
      renderSuggestions(query, result);
    },
    onError: () => {
      const query = input.value.trim();
      if (!query) {
        close();
        return;
      }
      renderSuggestions(query, { suggestions: [], hasExactMatch: false });
    },
  });

  const handleInput = () => {
    const query = input.value.trim();
    if (query.length < minLength) {
      searcher.cancel();
      close();
      return;
    }
    searcher.run(query);
  };

  const handleKeydown = (event) => {
    if (resultsContainer.hidden) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(activeIndex <= 0 ? getOptions().length - 1 : activeIndex - 1);
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      const chosen = getOptions()[activeIndex];
      if (chosen) {
        event.preventDefault();
        chosen.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      searcher.cancel();
      close();
    }
  };

  const handleOutsidePointer = (event) => {
    const field = input.closest('.autocomplete-field') || input.parentElement;
    if (field && !field.contains(event.target)) {
      searcher.cancel();
      close();
    }
  };

  input.addEventListener('input', handleInput);
  input.addEventListener('keydown', handleKeydown);
  document.addEventListener('pointerdown', handleOutsidePointer);

  return {
    close: () => {
      searcher.cancel();
      close();
    },
    refresh: () => {
      const query = input.value.trim();
      if (query.length >= minLength) searcher.run(query);
      else close();
    },
    destroy: () => {
      searcher.cancel();
      close();
      input.removeEventListener('input', handleInput);
      input.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('pointerdown', handleOutsidePointer);
    },
  };
}
