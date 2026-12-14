/** Avoid redundant DOM mutations when startup, settings and previews share variables. */
export function applyStyleVariables(
  style: CSSStyleDeclaration,
  variables: Readonly<Record<string, string>>,
): void {
  for (const [name, value] of Object.entries(variables)) {
    if (style.getPropertyValue(name) !== value) style.setProperty(name, value)
  }
}
