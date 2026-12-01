import "./ui/app-shell.js";

const mount = document.querySelector("#app");
if (mount) {
  mount.append(document.createElement("app-shell"));
}
