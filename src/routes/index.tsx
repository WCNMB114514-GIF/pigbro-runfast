import { createFileRoute } from "@tanstack/react-router";
import { GameScreen } from "@/game/ui";

export const Route = createFileRoute("/")({ component: GameScreen });
