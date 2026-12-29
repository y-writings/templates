import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const baseline = await readFile(
  new URL("../.mise/config.baseline.toml", import.meta.url),
  "utf8",
);
const workflow = await readFile(
  new URL("../.github/workflows/00-security-scan.yaml", import.meta.url),
  "utf8",
);

test("security scan image uses the same betterleaks version as mise", () => {
  const miseVersion = baseline.match(
    /"aqua:betterleaks\/betterleaks" = "([^"]+)"/,
  )?.[1];
  assert.ok(miseVersion, "mise baseline is missing the betterleaks tool pin");
  const image = workflow.match(
    /image: ghcr\.io\/betterleaks\/betterleaks:v([^@\s]+)@(sha256:[0-9a-f]{64})/,
  );
  assert.ok(image, "security scan workflow is missing a pinned betterleaks image");
  assert.equal(
    image[1],
    miseVersion,
    `security scan uses betterleaks ${image[1]} but mise pins ${miseVersion}`,
  );
});
