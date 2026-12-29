import { createRoot } from "react-dom/client";
import { GameScreen } from "@/game/ui";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing game root element");

createRoot(root).render(<GameScreen />);
