export function label(slider: HTMLInputElement, text: string) {
  if (slider.getAttribute("aria-valuetext") === text) return;
  slider.setAttribute("aria-valuetext", text);
  (slider.previousElementSibling as HTMLOutputElement).value = text;
  slider.style.setProperty(
    "--position",
    `${(100 * (slider.valueAsNumber - Number(slider.min))) / (Number(slider.max) - Number(slider.min))}%`,
  );
}
export function paint(input: HTMLInputElement, unit = "%") {
  label(input, input.value + unit);
}
