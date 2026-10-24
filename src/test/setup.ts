import "@testing-library/jest-dom/vitest";

if (typeof window !== "undefined" && typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal =
    HTMLDialogElement.prototype.showModal ||
    function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
  HTMLDialogElement.prototype.show =
    HTMLDialogElement.prototype.show ||
    function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
  HTMLDialogElement.prototype.close =
    HTMLDialogElement.prototype.close ||
    function (this: HTMLDialogElement, returnValue?: string) {
      this.removeAttribute("open");
      if (typeof returnValue === "string") {
        this.returnValue = returnValue;
      }
      this.dispatchEvent(new Event("close"));
    };
}

