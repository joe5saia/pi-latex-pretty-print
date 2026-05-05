import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import extension from "../extensions/latex-pretty-print.ts";

interface TextPart {
	readonly type: "text";
	readonly text: string;
}

interface AssistantMessage {
	readonly role: "assistant";
	readonly content: readonly TextPart[];
}

interface MessageEndEvent {
	readonly type: "message_end";
	readonly message: AssistantMessage;
}

interface MessageEndResult {
	readonly message?: AssistantMessage;
}

type MessageEndHandler = (event: MessageEndEvent) => MessageEndResult | undefined;

interface PiHarness {
	on(event: "message_end", handler: MessageEndHandler): void;
	registerCommand(name: string, command: unknown): void;
}

const GOLDEN_INPUT_PATH = join(import.meta.dirname, "golden-input.md");
const GOLDEN_OUTPUT_PATH = join(import.meta.dirname, "golden-output.txt");
const GOLDEN_IMAGE_PATH = join(import.meta.dirname, "golden-output.png");

const shouldUpdateGolden = process.env.UPDATE_GOLDEN === "1";

describe("LaTeX pretty-print golden output", () => {
	it("matches the end-to-end text and image goldens", async () => {
		const input = await readFile(GOLDEN_INPUT_PATH, "utf8");
		const output = runExtension(input);
		const image = await renderTerminalImage(output);

		if (shouldUpdateGolden) {
			await mkdir(dirname(GOLDEN_OUTPUT_PATH), { recursive: true });
			await writeFile(GOLDEN_OUTPUT_PATH, output, "utf8");
			await writeFile(GOLDEN_IMAGE_PATH, image);
			return;
		}

		await expect(output).toMatchFileSnapshot(GOLDEN_OUTPUT_PATH);
		const expectedImage = await readFile(GOLDEN_IMAGE_PATH);
		expect(image.equals(expectedImage)).toBe(true);
	});
});

function runExtension(input: string): string {
	let handler: MessageEndHandler | undefined;

	const pi: PiHarness = {
		on(event, nextHandler): void {
			if (event === "message_end") handler = nextHandler;
		},
		registerCommand(): void {},
	};

	// The harness implements only the ExtensionAPI members used by this extension.
	extension(pi as Partial<ExtensionAPI> as ExtensionAPI);
	if (!handler) throw new Error("Extension did not register a message_end handler.");

	const message: AssistantMessage = {
		role: "assistant",
		content: [{ type: "text", text: input }],
	};
	const result = handler({ type: "message_end", message });
	const output = result?.message?.content[0]?.text;
	if (typeof output !== "string") throw new Error("Extension did not return transformed text.");
	return output;
}

async function renderTerminalImage(text: string): Promise<Buffer> {
	const fontSize = 18;
	const lineHeight = 24;
	const padding = 24;
	const escapedLines = text.split("\n").map(escapeXml);
	const width = 980;
	const height = Math.max(1, escapedLines.length) * lineHeight + padding * 2;
	const rows = escapedLines
		.map((line, index) => `<text x="${padding}" y="${padding + fontSize + index * lineHeight}">${line || " "}</text>`)
		.join("\n");
	const svg = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#101014"/>
  <g fill="#f3f3f3" font-family="Menlo, Monaco, Consolas, monospace" font-size="${fontSize}">
    ${rows}
  </g>
</svg>`;

	return sharp(Buffer.from(svg)).png().toBuffer();
}

function escapeXml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/\"/g, "&quot;")
		.replace(/'/g, "&apos;");
}
