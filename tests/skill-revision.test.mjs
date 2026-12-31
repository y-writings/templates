import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const workflow = readFileSync(
	".github/workflows/00-semantic-pr-check.yaml",
	"utf8",
);
const job = workflow.split("\n  skill-revision:\n")[1];

test("revision check is public opt-in and isolated from title permissions", () => {
	assert.match(
		job,
		/^ {4}if: github\.event\.repository\.visibility == 'public' && vars\.SKILL_REVISION_REQUIRED == 'true'\n {4}permissions: \{\}\n {4}runs-on: ubuntu-latest\n {4}steps:\n {6}- name: Check measured revisions\n {8}shell: python3 -I -B \{0\} --event\n {8}run: \|\n/,
	);
	assert.doesNotMatch(
		job,
		/uses:|\$\{\{|secrets\.|github\.token|checkout|requests|urllib|subprocess|\beval\(/,
	);
});

test("workflow event and local stdin enforce the same measured format", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "skill-revision-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const script = join(dir, "check.py");
	const event = join(dir, "event.json");
	writeFileSync(
		script,
		job.split("        run: |\n")[1].replace(/^ {10}/gm, ""),
	);
	const a = "abcdef1234".repeat(4);
	const b = "0123456789".repeat(4);
	const line = `SKILL Revision: ${a}`;
	const fence = "```";
	const good = [
		`> [first]: /one\n> [second]: /two "\`"\n${line}\n> \``,
		`> [ref]: /url "\`"\n${line}\n> \``,
		`> [ref]: /url\`\n${line}\n> \``,
		`> [ref]: <url>\n> 'title \`'\n${line}\n> \``,
		`> [ref]: /url (title \`)\n${line}\n> \``,
		`> [example](https://example.com/\`)\n${line}\n> \``,
		`> ![example](<path with \`>)\n${line}\n> \``,
		`> [example](a(b\`)c)\n${line}\n> \``,
		`> ![example](image "title \`")\n${line}\n> \``,
		`> [example](url\n> 'title \`')\n${line}\n> \``,
		`> [example](url (title \`))\n${line}\n> \``,
		...["- - -", "* * *", "-  -   -"].map(
			(rule) => `> ${rule}\n>     \`\n${line}\n> \``,
		),
		`> 1. - - -\n>        \`\n${line}\n> \``,
		`> - > ~~~\n>   > \`\n${line}\n> > \``,
		`> - > 1. > ~~~\n>   >    > \`\n${line}\n> > > \``,
		`> - > # Heading \`\n${line}\n>   > \``,
		`> - > <pre>\n>   > \`\n${line}\n>   > \``,
		`> - # Heading \`\n${line}\n> \``,
		`> 1. - ### Heading \`\n${line}\n> \``,
		`> - intro\n>     # Heading \`\n${line}\n> \``,
		`> - example \`\n${line}\n> - new item \``,
		...["<?pi?>", "<!DOCTYPE html>", "<![CDATA[text]]>"].flatMap((block) => [
			`> \`\n${block}\n${line}\n> \``,
			`> text <!--\n${block}\n${line}\n-->`,
		]),
		`> text <span\n> title="\`">\n${line}\n> \``,
		`> > text <span\n> > title="\`">\n${line}\n> > \``,
		`> text <?pi \` ?>\n${line}\n> \``,
		`> text <![CDATA[\`]]>\n${line}\n> \``,
		`> text <!DOCTYPE \`>\n${line}\n> \``,
		`> text <https://example.com/\`>\n${line}\n> \``,
		`> - intro\n>     ~~~\n>     \`\n${line}\n> \``,
		`> - intro\n>\n>     ~~~\n>     \`\n${line}\n> \``,
		`> 1. intro\n>    - inner\n>      ~~~\n>      \`\n${line}\n> \``,
		`> - - inner\n>   outer\n>     ~~~\n>     \`\n${line}\n> \``,
		...[
			"# Heading",
			"---",
			"- item",
			"1. item",
			"> # Heading",
			"> > nested",
		].map((boundary) => `> text <!--\n${boundary}\n${line}\n-->`),
		`> text <span title="\n# Heading\n${line}\n">`,
		`> text <!--\n~~~\n~~~\n${line}\n-->`,
		`> text <!--\n>\n${line}\n> -->`,
		`> text <!-- \` -->\n${line}\n> \``,
		`> text <span title="\`">word</span>\n${line}\n> \``,
		`> text <!--\n> \` -->\n${line}\n> \``,
		`> text <code>example\n\n${line}`,
		`> - ~~~\n>   \`\n${line}\n> \``,
		`> 12. ${fence}\n>     \`\n${line}\n> \``,
		`> - + ~~~\n>     \`\n${line}\n> \``,
		`> - <span>\n>   \`\n${line}\n> \``,
		...["<span>", "</span>", "<?xml", "<!DOCTYPE html", "<![CDATA["].map(
			(tag) => `> ${tag}\n> \`\n${line}\n> \``,
		),
		`>\t  \`\n${line}\n> \``,
		`> \t  \`\n${line}\n> \``,
		`> ~~~\n> \`\n${line}\n> \``,
		`> > ${fence}js\n> > \`\n${line}\n> > \``,
		`> ~~~~\n> ~~~\n> \`\n${line}\n> \``,
		`>     \`\n${line}\n> \``,
		`> <!-- \` -->\n${line}\n> \``,
		`> <pre>\n> \`\n${line}\n> \``,
		`<div\n\n${line}`,
		`<table>\n${line}\n</table>`,
		`Compare a<div and b<c.\n${line}`,
		`<div-example\n${line}`,
		`Compare a<pre and b<c.\n\n${line}`,
		`<pre\n</pre>\n\n${line}`,
		`Handle a<b and b<c.\n\n${line}`,
		`Compare a<b and c>d.\n\n${line}`,
		`> \`\n>\n${line}\n> \``,
		`> \`\n\n${line}\n> \``,
		`> \`example\n> end\`\n${line}`,
		`> \`\n${line}\n> \`\``,
		`> \`\`\`html\n> <!--\n> \`\`\`\n\n${line}`,
		`> > ~~~\n> > <pre>\n> > ~~~\n${line}`,
		`<div title=">\n<!--">Details</div>\n${line}`,
		`<pre>sample</pre >\n${line}`,
		`Use the <code-block> custom element.\n\n${line}`,
		`<pre-commit> and <script-info>\n${line}`,
		`[details](example "visible")\n${line}`,
		`![visible](image)\n${line}`,
		`# Literal \` token\n${line}\nA later \` token.`,
		`Earlier \`\n${line}\n### Heading \``,
		`### Example \`<!--\`\n${line}`,
		`Earlier \`\n***\n${line}\nLater \``,
		`Earlier \`\n===\n${line}\nLater \``,
		`Earlier \`\n${line}\n- item \``,
		`Earlier \`\n${line}\n> quote \``,
		`Example:\n\n    <!--\n\n${line}`,
		`    sample\n    <pre>\n\n\t<!--\n${line}`,
		`# Example\n   \t<code>\n${line}`,
		`<!--\n\n    -->\n${line}`,
		`Handle \\<!-- tokens correctly.\n\n${line}`,
		`Literal \\<pre> and \\\`\n${line}\n\``,
		`\\\`\`<!--\`\n${line}`,
		`Handle \`<!--\ncorrectly\`.\n${line}`,
		`Example \`\`text\n\` <pre>\nend\`\` then <!-- ok -->\n${line}`,
		`Literal \`\n\n${line}\n\n\``,
		`Handle \`<!--\` tokens correctly.\n${line}`,
		`Explain \`<pre>\` and \`\`a \` <!--\`\` here.\n${line}`,
		`<!-- \` --> \`<code>\`\n${line}`,
		line,
		`# Title\r\n\r\n${line}, ${b}\r\n\r\n<!-- stats -->`,
		`<!--\n~~~\n-->\n${fence}js\n<!--\n${fence}\n${line}\n$(exit 1) \${{ secrets.TEST }}`,
	];
	const bad = [
		`> ordinary\n> [ref]: /url "\`"\n${line}\n> \``,
		`> [ref]: /url "\`" extra\n${line}\n> \``,
		`> [ref]: /url\n> text \`\n${line}\n> \``,
		`> [example](url\`) \`\n${line}\n> \``,
		`> [example](url\`\n${line}\n> \``,
		`> \\[example](url\`)\n${line}\n> \``,
		`> - - item\n>     \`\n${line}\n>     \``,
		`> - > text \`\n${line}\n>   > \``,
		`> - > ~~~\n>   > ~~~\n>   > \`\n${line}\n>   > \``,
		`> - #Literal \`\n${line}\n>   \``,
		`> text <span\n> title="\`"> \`\n${line}\n> \``,
		`> text <?pi \` ?> \`\n${line}\n> \``,
		`> text <![CDATA[\`]]> \`\n${line}\n> \``,
		`> - intro\n>     ~~~\n>     ~~~\n>   \`\n${line}\n> \``,
		`> - intro\n>     ~~~\n> \`\n${line}\n> \``,
		`> text <!--\ncontinued\n${line}\n> -->`,
		`> text <span title="\ncontinued\n${line}\n">`,
		`> text <!-- \` --> \`\n${line}\n> \``,
		`> text <span title="\`"> \`\n${line}\n> \``,
		`> text \\<span title="\`">\n${line}\n> \``,
		`> - ~~~\n> \`\n${line}\n> \``,
		`> - ~~~\n>   ~~~\n>   \`\n${line}\n> \``,
		`> - text \`\n${line}\n>   \``,
		`> paragraph\n> <span>\n> \`\n${line}\n> \``,
		`> <span>inline \`\n${line}\n> \``,
		`> <?xml ?>\n> \`\n${line}\n> \``,
		`>\t \`\n${line}\n> \``,
		`> \t \`\n${line}\n> \``,
		`> ~~~\n> ~~~~\n> \`\n${line}\n> \``,
		`> ~~~\n\n> \`\n${line}\n> \``,
		`<div title=">\n${line}\n</div>`,
		`<div\n${line}\n</div>`,
		`  <TABLE class="wide"\n${line}\n</TABLE>`,
		`</section\n${line}\n>`,
		...["pre", "script", "STYLE", "textarea"].map(
			(tag) => `<${tag}\n\n${line}\n</${tag}>`,
		),
		`> \`\n${line}\n> \``,
		`> example \`\`\nlazy continuation\n${line}\n> end\`\``,
		`> > \`\n${line}\n\``,
		`a<b <!--\n\n${line}\n-->`,
		`<span data-x=ok disabled title=">\n${line}\n">text</span>`,
		`<div title="\n${line}\n">Details</div>`,
		`<span\n title='>\n\n${line}\n'>Details</span>`,
		`<!--\n> \`\`\`\n${line}`,
		`<code class="example">\n${line}\n</code>`,
		`[details](example "Details\n${line}\nmore details")`,
		`[details](<example>\n'Notes\n${line}\nend')`,
		`[ref]: example (Details\n${line}\nend)`,
		`![alt\n${line}\ntext](image)`,
		`#Literal \` token\n${line}\nA later \` token.`,
		`Earlier \`\n<!-- \`\n${line}`,
		`Paragraph\n    <!--\n${line}`,
		`Example:\n\n   <!--\n${line}`,
		`    sample\n<!--\n${line}`,
		`\\\\<!--\n${line}`,
		`\\\` <!-- \`\n${line}`,
		`\\\\\`\n${line}\n\``,
		`text\r~~~\n${line}`,
		`Inside \`code\n${line}\nend\``,
		`\`\`code\n\`\n${line}\n\`\``,
		`Example \`<!--\nend\` <!--\n${line}`,
		`Unmatched \` <!--\n${line}`,
		`Example \`<!--\` then <!--\n${line}`,
		`<!-- \`<pre>\`\n${line}`,
		null,
		"",
		"SKILL Revision:",
		...[
			"",
			"<sha>",
			"unavailable\nNo measurement",
			a.slice(1),
			`${a}a`,
			a.toUpperCase(),
			"0".repeat(40),
			`${a}, ${a}`,
			`${a},${b}`,
			`${a},  ${b}`,
			`${a}, `,
			`${a} `,
		].map((value) => `SKILL Revision: ${value}`),
		`${line}\n${line}`,
		`    ${line}`,
		`- ${line}`,
		`> ${line}`,
		`<!-- ${line} -->`,
		`<!--\n${line}\n-->`,
		`<pre>\n${line}\n</pre>`,
		`${fence}text\n${line}\n${fence}`,
		`  ~~~~\n~~~\n${line}\n~~~~`,
		`~~~\n${line}`,
		readFileSync(".github/pull_request_template.md", "utf8"),
	];
	for (const body of [...good, ...bad]) {
		writeFileSync(event, JSON.stringify({ pull_request: { body } }));
		const ci = spawnSync("python3", ["-I", "-B", script, "--event"], {
			env: { ...process.env, GITHUB_EVENT_PATH: event },
			encoding: "utf8",
		});
		const local = spawnSync("mise", ["run", "00:skill-revision"], {
			input: body ?? "",
			encoding: "utf8",
		});
		for (const result of [ci, local]) {
			assert.equal(
				result.status,
				good.includes(body) ? 0 : 1,
				`${body}\n${result.stderr}`,
			);
			if (!good.includes(body))
				assert.match(result.stderr, /Expected one visible/);
		}
	}
});
