import "./global.css";
import "./app";

const root = document.querySelector("#app");
if (root) {
  root.append(document.createElement("replace-studio"));
}
