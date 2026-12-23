// Publish only complete builds. On an editing error keep serving the last good page.
export function preview(build, report = console.error) {
  let html = build();
  return {
    get html() {
      return html;
    },
    refresh() {
      try {
        html = build();
        return true;
      } catch (error) {
        report(error);
        return false;
      }
    },
  };
}
