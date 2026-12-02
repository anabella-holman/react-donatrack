export function bindSteppers(root) {
  root.querySelectorAll('[data-stepper]').forEach((stepper) => {
    const input = stepper.querySelector('input[type="number"]');
    const decrement = stepper.querySelector('[data-stepper-action="decrement"]');
    const increment = stepper.querySelector('[data-stepper-action="increment"]');
    const min = Number(input.min) || 1;
    const max = input.max ? Number(input.max) : Infinity;

    const clamp = (value) => Math.min(max, Math.max(min, value));

    const sync = () => {
      const current = parseInt(input.value, 10);
      decrement.disabled = !Number.isNaN(current) && current <= min;
      increment.disabled = Number.isFinite(max) && !Number.isNaN(current) && current >= max;
    };

    const updateBy = (delta) => {
      const current = parseInt(input.value, 10);
      const base = Number.isNaN(current) ? min : current;
      input.value = String(clamp(base + delta));
      sync();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    decrement.addEventListener('click', () => updateBy(-1));
    increment.addEventListener('click', () => updateBy(1));
    input.addEventListener('input', sync);
    input.addEventListener('change', () => {
      const current = parseInt(input.value, 10);
      if (!Number.isNaN(current)) input.value = String(clamp(current));
      sync();
    });
    sync();
  });
}
