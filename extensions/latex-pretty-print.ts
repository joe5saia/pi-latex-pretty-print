import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

interface TextPart {
	readonly type: "text";
	readonly text: string;
}

interface MathSegment {
	readonly kind: "math";
	readonly source: string;
	readonly delimiter: "bracket" | "display" | "dollar";
}

interface TextSegment {
	readonly kind: "text";
	readonly text: string;
}

interface UnknownRecord {
	readonly [key: string]: unknown;
}

type Segment = MathSegment | TextSegment;

const GREEK_AND_OPERATORS = new Map<string, string>([
	["alpha", "α"],
	["beta", "β"],
	["gamma", "γ"],
	["delta", "δ"],
	["Delta", "Δ"],
	["epsilon", "ε"],
	["theta", "θ"],
	["lambda", "λ"],
	["mu", "μ"],
	["pi", "π"],
	["rho", "ρ"],
	["sigma", "σ"],
	["Sigma", "Σ"],
	["tau", "τ"],
	["phi", "φ"],
	["omega", "ω"],
	["Omega", "Ω"],
	["infty", "∞"],
	["cdot", "·"],
	["times", "×"],
	["leq", "≤"],
	["geq", "≥"],
	["neq", "≠"],
	["approx", "≈"],
	["rightarrow", "→"],
	["leftarrow", "←"],
	["sum", "∑"],
	["int", "∫"],
	["prod", "∏"],
	["partial", "∂"],
	["nabla", "∇"],
]);

const SUBSCRIPT_DIGITS = new Map<string, string>([
	["0", "₀"],
	["1", "₁"],
	["2", "₂"],
	["3", "₃"],
	["4", "₄"],
	["5", "₅"],
	["6", "₆"],
	["7", "₇"],
	["8", "₈"],
	["9", "₉"],
	["+", "₊"],
	["-", "₋"],
	["=", "₌"],
	["(", "₍"],
	[")", "₎"],
	["a", "ₐ"],
	["e", "ₑ"],
	["h", "ₕ"],
	["i", "ᵢ"],
	["j", "ⱼ"],
	["k", "ₖ"],
	["l", "ₗ"],
	["m", "ₘ"],
	["n", "ₙ"],
	["o", "ₒ"],
	["p", "ₚ"],
	["r", "ᵣ"],
	["s", "ₛ"],
	["t", "ₜ"],
	["u", "ᵤ"],
	["v", "ᵥ"],
	["x", "ₓ"],
]);

const SUPERSCRIPT_DIGITS = new Map<string, string>([
	["0", "⁰"],
	["1", "¹"],
	["2", "²"],
	["3", "³"],
	["4", "⁴"],
	["5", "⁵"],
	["6", "⁶"],
	["7", "⁷"],
	["8", "⁸"],
	["9", "⁹"],
	["+", "⁺"],
	["-", "⁻"],
	["=", "⁼"],
	["(", "⁽"],
	[")", "⁾"],
	["n", "ⁿ"],
	["i", "ⁱ"],
]);

export default function (pi: ExtensionAPI): void {
	let enabled = true;

	pi.on("message_end", (event) => {
		if (!enabled || event.message.role !== "assistant") return;

		const content = event.message.content;
		if (!Array.isArray(content)) return;

		const nextContent = content.map((part) => {
			if (!isTextPart(part)) return part;
			return { ...part, text: prettyPrintLatex(part.text) };
		});

		const changed = nextContent.some((part, index) => {
			const original = content[index];
			return isTextPart(original) && isTextPart(part) && original.text !== part.text;
		});

		if (!changed) return;
		return { message: { ...event.message, content: nextContent } };
	});

	pi.registerCommand("latex-pretty", {
		description: "Toggle Unicode pretty-printing for LaTeX display equations in assistant output",
		handler: async (args, ctx) => {
			const normalized = args.trim().toLowerCase();
			if (normalized === "on") enabled = true;
			if (normalized === "off") enabled = false;
			if (normalized === "toggle" || normalized === "") enabled = !enabled;
			ctx.ui.notify(`LaTeX pretty printing ${enabled ? "enabled" : "disabled"}`, "info");
		},
	});
}

function isTextPart(value: unknown): value is TextPart {
	if (!isRecord(value)) return false;
	return value.type === "text" && typeof value.text === "string";
}

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === "object" && value !== null;
}

export function prettyPrintLatex(text: string): string {
	const segments = parseSegments(text);
	if (!segments.some((segment) => segment.kind === "math")) return text;

	return segments
		.map((segment) => {
			if (segment.kind === "text") return segment.text;
			return renderMathBlock(segment.source);
		})
		.join("");
}

function parseSegments(text: string): Segment[] {
	const lines = text.split(/(\n)/);
	const segments: Segment[] = [];
	let buffer = "";
	let mathBuffer: string[] | undefined;
	let delimiter: MathSegment["delimiter"] = "bracket";

	const flushText = (): void => {
		if (buffer.length === 0) return;
		segments.push({ kind: "text", text: buffer });
		buffer = "";
	};

	for (let index = 0; index < lines.length; index += 2) {
		const line = lines[index] ?? "";
		const newline = lines[index + 1] ?? "";
		const trimmed = line.trim();

		if (mathBuffer) {
			const isClosingDelimiter =
				(delimiter === "bracket" && trimmed === "]") ||
				(delimiter === "display" && trimmed === "\\]") ||
				(delimiter === "dollar" && trimmed === "$$");

			if (isClosingDelimiter) {
				segments.push({ kind: "math", source: mathBuffer.join("\n"), delimiter });
				mathBuffer = undefined;
				continue;
			}

			mathBuffer.push(line);
			continue;
		}

		if (trimmed === "[" || trimmed === "\\[" || trimmed === "$$") {
			flushText();
			delimiter = trimmed === "[" ? "bracket" : trimmed === "\\[" ? "display" : "dollar";
			mathBuffer = [];
			continue;
		}

		buffer += line + newline;
	}

	if (mathBuffer) {
		buffer += `[\n${mathBuffer.join("\n")}`;
	}
	flushText();
	return segments;
}

function renderMathBlock(source: string): string {
	const matrix = renderBmatrix(source);
	const rendered = matrix ?? normalizeExpression(source);
	return `\n${rendered}\n`;
}

function renderBmatrix(source: string): string | undefined {
	const match = source.match(/([\s\S]*?)\\begin\{bmatrix\}([\s\S]*?)\\end\{bmatrix\}([\s\S]*)/);
	if (!match) return undefined;

	const prefix = normalizeExpression(match[1].trim());
	const rows = match[2]
		.split(/\\\\/)
		.map((row) => normalizeExpression(row.trim()))
		.filter((row) => row.length > 0);
	const suffix = normalizeExpression(match[3].trim());
	const width = Math.max(...rows.map((row) => visibleLength(row)), 1);
	const matrixRows = rows.map((row, index) => {
		const left = index === 0 ? "⎡" : index === rows.length - 1 ? "⎣" : "⎢";
		const right = index === 0 ? "⎤" : index === rows.length - 1 ? "⎦" : "⎥";
		return `${left} ${row.padEnd(width)} ${right}`;
	});

	const firstLine = prefix.length > 0 ? `${prefix} ${matrixRows[0] ?? ""}` : (matrixRows[0] ?? "");
	const rest = matrixRows.slice(1).map((row) => `${" ".repeat(Math.max(0, visibleLength(prefix) + 1))}${row}`);
	const allRows = [firstLine, ...rest];
	if (suffix.length > 0) allRows.push(suffix);
	return allRows.join("\n");
}

function normalizeExpression(source: string): string {
	let output = source.trim();
	output = output.replace(/\\left\s*/g, "");
	output = output.replace(/\\right\s*/g, "");
	output = output.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
	output = output.replace(/\\sqrt\{([^{}]+)\}/g, "√($1)");
	output = output.replace(/\\text\{([^}]*)\}/g, "$1");
	output = output.replace(/\\operatorname\{([^}]*)\}/g, "$1");
	output = output.replace(/\\log(?=[^A-Za-z]|$)/g, "log");
	output = output.replace(/\\Delta(?=[^A-Za-z]|$)/g, "Δ");
	output = output.replace(
		/\\([A-Za-z]+)(?=[^A-Za-z]|$)/g,
		(_match, name: string) => GREEK_AND_OPERATORS.get(name) ?? name,
	);
	output = output.replace(/_\{([^}]*)\}/g, (_match, value: string) => toScript(value, SUBSCRIPT_DIGITS));
	output = output.replace(/\^\{([^}]*)\}/g, (_match, value: string) => toScript(value, SUPERSCRIPT_DIGITS));
	output = output.replace(/_([A-Za-z0-9+\-=()])/g, (_match, value: string) => toScript(value, SUBSCRIPT_DIGITS));
	output = output.replace(/\^([A-Za-z0-9+\-=()])/g, (_match, value: string) => toScript(value, SUPERSCRIPT_DIGITS));
	output = output.replace(/\\,/g, " ");
	output = output.replace(/\s+/g, " ");
	return output;
}

function toScript(value: string, glyphs: ReadonlyMap<string, string>): string {
	return Array.from(value)
		.map((char) => glyphs.get(char) ?? char)
		.join("");
}

function visibleLength(value: string): number {
	return Array.from(value).length;
}
