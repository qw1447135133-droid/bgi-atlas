import { mount } from "svelte";
import "./app.css";
import Research from "./lib/ui/Research.svelte";

mount(Research, { target: document.getElementById("app")! });
