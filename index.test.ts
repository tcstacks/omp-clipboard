import { describe, expect, it } from "bun:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";

import factory from "./index";

function fakePi() {
	const stringSchema = { describe: () => ({}) };
	return {
		zod: {
			string: () => stringSchema,
			object: (shape: Record<string, unknown>) => ({ shape }),
		},
	};
}

async function createFakePbcopy(capturePath: string): Promise<string> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "omp-clipboard-plugin-"));
	const executable = path.join(dir, "pbcopy");
	await fs.writeFile(executable, `#!/bin/sh\n/bin/cat > ${JSON.stringify(capturePath)}\n`, { mode: 0o755 });
	return dir;
}

describe("omp-clipboard plugin", () => {
	it("registers the clipboard tool contract", () => {
		const tool = factory(fakePi());

		expect(tool.name).toBe("clipboard");
		expect(tool.approval).toBe("write");
		expect(tool.strict).toBe(true);
		expect(tool.description).toContain("system clipboard");
	});

	it("copies exact unicode content through the platform clipboard command", async () => {
		const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "omp-clipboard-capture-"));
		const capture = path.join(tmp, "clipboard.txt");
		const fakeBin = await createFakePbcopy(capture);
		const oldPath = process.env.PATH;
		process.env.PATH = `${fakeBin}:/bin:/usr/bin`;

		try {
			const tool = factory(fakePi());
			const content = "Prompt line one\nUnicode check: π → paste\n";
			const result = await tool.execute("test", { content }, undefined, undefined, undefined);

			expect(await fs.readFile(capture, "utf8")).toBe(content);
			expect(result.content).toEqual([{ type: "text", text: "Copied 44 bytes to clipboard via pbcopy." }]);
			expect(result.details).toEqual({ bytes: 44, command: "pbcopy" });
		} finally {
			process.env.PATH = oldPath;
		}
	});
});
