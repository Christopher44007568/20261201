import "./styles.css";
import { CargoLensApp } from "./app";

const root = document.getElementById("app");
if (!root) throw new Error("Application root is missing");

new CargoLensApp(root);
