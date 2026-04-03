import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { buildPrompt } from "../ritual-prompts.mjs";

type RitualCommand = "capture" | "start" | "stop" | "weekly" | "weekly-questions";

function registerRitual(pi: ExtensionAPI, command: RitualCommand, description: string) {
	pi.registerCommand(command, {
		description,
		handler: async (args, ctx) => {
			if (!ctx.isIdle()) {
				ctx.ui.notify(`/${command} can't start while the agent is busy.`, "warning");
				return;
			}

			try {
				const prompt = buildPrompt({ command, prompt: args.trim() });
				if (command === "capture" && !args.trim()) {
					throw new Error("Usage: /capture <item>");
				}
				pi.sendUserMessage(prompt);
			} catch (error) {
				ctx.ui.notify(error instanceof Error ? error.message : String(error), "warning");
			}
		},
	});
}

export default function worldlyRitualsExtension(pi: ExtensionAPI) {
	registerRitual(pi, "capture", "Capture a new open loop into the workspace");
	registerRitual(pi, "start", "Run the morning start ritual");
	registerRitual(pi, "stop", "Run the evening shutdown ritual");
	registerRitual(pi, "weekly", "Run the weekly review ritual");
	registerRitual(pi, "weekly-questions", "Ask the 3 high-leverage weekly questions before drafting");
}
