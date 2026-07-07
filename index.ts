import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import type { CustomToolFactory } from "@oh-my-pi/pi-coding-agent";

interface ClipboardCommand {
	command: string;
	args: string[];
}

function candidateClipboardCommands(platform = process.platform): ClipboardCommand[] {
	if (platform === "darwin") return [{ command: "pbcopy", args: [] }];
	if (platform === "win32") return [{ command: "clip", args: [] }];
	return [
		{ command: "wl-copy", args: [] },
		{ command: "xclip", args: ["-selection", "clipboard"] },
		{ command: "xsel", args: ["--clipboard", "--input"] },
	];
}

async function isExecutableOnPath(command: string, pathEnv = process.env.PATH ?? ""): Promise<boolean> {
	const extensions = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";") : [""];
	const separator = os.platform() === "win32" ? ";" : ":";
	const directories = pathEnv.split(separator).filter(Boolean);
	for (const directory of directories) {
		for (const extension of extensions) {
			try {
				await fs.access(`${directory}/${command}${extension}`, fsConstants.X_OK);
				return true;
			} catch {
				// Continue searching PATH.
			}
		}
	}
	return false;
}

async function resolveClipboardCommand(): Promise<ClipboardCommand | null> {
	for (const command of candidateClipboardCommands()) {
		if (await isExecutableOnPath(command.command)) return command;
	}
	return null;
}

async function writeClipboard(content: string, command: ClipboardCommand): Promise<void> {
	await new Promise<void>((resolve, reject) => {
		const child = spawn(command.command, command.args, { stdio: ["pipe", "ignore", "pipe"] });
		const stderrChunks: Buffer[] = [];
		child.stderr.on("data", chunk => {
			if (Buffer.isBuffer(chunk)) stderrChunks.push(chunk);
		});
		child.on("error", reject);
		child.on("close", code => {
			if (code === 0) {
				resolve();
				return;
			}
			const stderr = Buffer.concat(stderrChunks).toString("utf8").trim();
			reject(new Error(`${command.command} exited with code ${code}${stderr ? `: ${stderr}` : ""}`));
		});
		child.stdin.end(content);
	});
}

const factory: CustomToolFactory = pi => ({
	name: "clipboard",
	label: "Clipboard",
	description:
		"Places exact text into the user's system clipboard for immediate paste. Use when the user explicitly asks to copy text, a prompt, or content to the clipboard.",
	approval: "write",
	strict: true,
	parameters: pi.zod.object({
		content: pi.zod.string().describe("Exact text to place in the user's clipboard"),
	}),

	async execute(_toolCallId, params, _onUpdate, _ctx, signal) {
		if (signal?.aborted) throw signal.reason;
		const command = await resolveClipboardCommand();
		if (!command) {
			return {
				isError: true,
				content: [{ type: "text", text: "No clipboard command found. Install pbcopy, wl-copy, xclip, xsel, or clip." }],
			};
		}
		await writeClipboard(params.content, command);
		const bytes = Buffer.byteLength(params.content, "utf8");
		return {
			content: [{ type: "text", text: `Copied ${bytes} bytes to clipboard via ${command.command}.` }],
			details: { bytes, command: command.command },
		};
	},
});

export default factory;
