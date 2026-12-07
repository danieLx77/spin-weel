export const menu = (page) => page.getByRole("dialog", { name: "Menu Pokémon", exact: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

export async function openMenuSection(page, section) {
  const drawer = menu(page);
  if (!await drawer.isVisible()) await button(page, "Menu Pokémon").click();
  if (await drawer.getByRole("region", { name: section, exact: true }).isVisible()) return;
  const back = button(drawer, "Voltar ao menu");
  if (await back.isVisible()) await back.click();
  await button(drawer, section).click();
}

export async function closeMenu(page) {
  const drawer = menu(page);
  if (await drawer.isVisible()) {
    await button(drawer, "Fechar menu").click();
    await drawer.waitFor({ state: "hidden" });
  }
}
