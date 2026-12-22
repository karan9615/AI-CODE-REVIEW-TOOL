import fs from "fs";
import path from "path";
import { runAI } from "../ai/aiRouter.js";
import { mrContentSchema, inlineReviewSchema } from "./reviewSchemas.js";
import { parseDiff, renderRows, resolveAnchor } from "./lineMapper.js";
import { cleanFix, resolveFix } from "./suggestedFix.js";
import logger from "../utils/logger.js";

// Cache rules to avoid repeated file reads
let cachedRules = null;

/**
 * Load review rules with caching
 */
function loadRules() {
  if (!cachedRules) {
    try {
      const rulesPath = path.join(process.cwd(), "config", "review.rules.json");
      cachedRules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
    } catch (err) {
      console.warn("⚠️ Failed to load review.rules.json:", err.message, "— using empty rules.");
      cachedRules = {};
    }
  }
  return cachedRules;
}

/**
 * Generate MR title + description
 */
export async function generateMRContent(
  model,
  diffs,
  apiKey = null,
  projectContext = "",
  jiraContext = "",
  repoContext = {}
) {
  const rules = loadRules();

  const contextString = projectContext
    ? `\n## PROJECT CONTEXT & GUIDELINES\nThe user has provided the following specific rules for this repository. You MUST adhere to these rules when analyzing the code:\n${projectContext}\n`
    : "";

  const jiraContextString = jiraContext
    ? `\n## JIRA BUSINESS CONTEXT (Requirements)\nThe following requirements were found for this feature in Jira. You MUST prioritize validating the code against these Acceptance Criteria and business logic:\n${jiraContext}\n`
    : "";

  // Build Repository Context String
  let repoContextStr = "";
  if (repoContext.configs && Object.keys(repoContext.configs).length > 0) {
    repoContextStr += "\n## REPOSITORY CONFIGURATION\n";
    for (const [filename, content] of Object.entries(repoContext.configs)) {
      repoContextStr += `### ${filename}\n\`\`\`\n${content}\n\`\`\`\n`;
    }
  }

  if (repoContext.docs && repoContext.docs.length > 0) {
    repoContextStr += "\n## REPOSITORY STANDARDS & ARCHITECTURE\n";
    repoContext.docs.forEach((doc) => {
      repoContextStr += `### ${doc.path}\n${doc.content}\n\n`;
    });
  }

  const prompt = `You are a Senior Software Engineer reviewing a GitLab Merge Request.
${contextString}
${jiraContextString}
${repoContextStr}
Your job is to generate a PRODUCTION-READY, ACCURATE Merge Request title and description based ONLY on the provided code diffs. Use the JIRA BUSINESS CONTEXT to understand the "WHY" behind the changes and the REPOSITORY CONFIGURATION/STANDARDS to ensure architectural compliance.

## Title (max 72 chars)
- Start with a strong verb (Fix, Add, Improve, Refactor, Remove, Update)
- Summarize the main change only, no punctuation at the end

## Description (Markdown)
1. **Summary**
  - 2–3 bullet points: WHAT changed and WHY (based only on diffs)
2. **Key Changes**
  - Bullet list, each item must map to a real diff
  - Do NOT repeat code, do NOT add generic or informational points
3. **Risks / Considerations**
  - Only mention risks that are clearly visible in the diff
  - If no real risks, say: "No significant risks identified"
4. **Testing Notes**
  - What should be manually verified (if testable)
  - If not testable, say so

## STRICT RULES
- Do NOT add any invented, generic, or informational comments
- Do NOT add anything not directly supported by the diffs
- Output must be concise, clear, and factual
- The output will be strictly validated against a JSON schema

 ## Review Rules
${JSON.stringify(rules, null, 2)}

## Code Diffs
${JSON.stringify(diffs, null, 2)}
`;

  try {
    const result = await runAI(model, prompt, {
      responseSchema: mrContentSchema,
      apiKey,
    });

    // Safety check: Some models might return an object for description instead of a string
    if (result.description && typeof result.description !== "string") {
      result.description = formatDescriptionToMarkdown(result.description);
    }

    if (!result.title || !result.description) {
      throw new Error("AI returned an empty title or description");
    }

    return result;
  } catch (error) {
    logger.error("❌ MR Content Generation Failed:", error.message);
    // Never return placeholder text: callers write this result to the MR
    throw error;
  }
}

/**
 * Format the AI-generated MR content into structured Markdown for GitLab.
 * Handles case-insensitivity in AI JSON keys (e.g., "Summary" vs "summary")
 * and maps them to beautiful, consistent GitLab sections with icons.
 */
export function formatDescriptionToMarkdown(data) {
  let parsedData = data;

  // 1. Attempt to parse if AI returned a stringified JSON block
  if (typeof data === "string" && (data.trim().startsWith("{") || data.trim().startsWith("["))) {
    try {
      parsedData = JSON.parse(data);
    } catch (e) {
      return data; // Fallback to raw text if parsing fails
    }
  }

  if (typeof parsedData !== "object" || parsedData === null) return String(parsedData);

  const d = parsedData;
  let markdown = "";

  /**
   * Helper to find a value by case-insensitive key and fuzzy matching (removes spaces/underscores)
   */
  const getFuzzyValue = (obj, targetKeys) => {
    const keys = Object.keys(obj);
    const normalize = (k) => k.toLowerCase().trim().replace(/[^a-z0-9]+/g, "");
    const normalizedTargetKeys = targetKeys.map(normalize);

    const matchKey = keys.find((k) => normalizedTargetKeys.includes(normalize(k)));
    return matchKey ? obj[matchKey] : null;
  };

  /**
   * Helper to format items into a clean bullet list without double-bullets
   */
  const formatList = (items) => {
    if (!items) return "";
    if (Array.isArray(items)) {
      return items
        .map((item) => {
          const cleanedItem = item.trim().startsWith("-") ? item.trim().substring(1).trim() : item.trim();
          return `- ${cleanedItem}\n`;
        })
        .join("");
    }
    return `${items}\n`;
  };

  // 1. Summary Section
  const summary = getFuzzyValue(d, ["summary", "mr_summary", "overview", "description"]);
  if (summary) {
    markdown += "### 📝 Summary\n";
    markdown += formatList(summary);
    markdown += "\n";
  }

  // 2. Key Changes Section
  const keyChanges = getFuzzyValue(d, ["key_changes", "keychanges", "changes", "features"]);
  if (keyChanges) {
    markdown += "### 🚀 Key Changes\n";
    markdown += formatList(keyChanges);
    markdown += "\n";
  }

  // 3. Risks & Considerations
  const risks = getFuzzyValue(d, ["risks_considerations", "risks", "risk_assessment", "considerations"]);
  if (risks) {
    markdown += "### ⚠️ Risks / Considerations\n";
    markdown += formatList(risks);
    markdown += "\n";
  }

  // 4. Testing Notes
  const testing = getFuzzyValue(d, ["testing_notes", "testing", "verification"]);
  if (testing) {
    markdown += "### 🧪 Testing Notes\n";
    markdown += formatList(testing);
    markdown += "\n";
  }

  return markdown.trim() || JSON.stringify(d, null, 2);
}

/**
 * Make sure every comment opens with the Issue section, without dropping
 * findings. A suggestion block written into the text would be applicable in
 * GitLab without any check, so it becomes a normal code block.
 */
function ensureIssueSection(text) {
  const comment = String(text ?? "")
    .replace(/(`{3,}|~{3,})\s*suggestion[^\n]*/g, "$1")
    .trim();
  return comment.includes("**Issue:**") ? comment : `**Issue:** ${comment}`;
}

const MAX_REJECTED_EXAMPLES = 20;

/** Earlier findings that developers rejected, as examples of what not to raise. */
function describeRejected(rejected) {
  const examples = rejected.filter(({ issue }) => issue).slice(0, MAX_REJECTED_EXAMPLES);
  if (examples.length === 0) return "";
  const lines = examples.map(
    ({ verdict, category, issue }) =>
      `- ${verdict === "minor" ? "Not important" : "Wrong"} (${category || "other"}): ${issue.replace(/\s+/g, " ")}`,
  );
  return `# FINDINGS DEVELOPERS REJECTED
Developers of this project checked these earlier findings and rejected them. Do not raise the same point again, and do not repeat the same mistake in reasoning. This does not apply to other problems, even in the same category or file: report those as usual.
${lines.join("\n")}
`;
}

/**
 * Generate inline review comments
 *
 * @returns {Promise<Object>} {
 *   comments,      findings with the exact diff `row` they belong to
 *   unplaced,      findings whose line could not be confirmed
 *   failedChunks,  parts of the diff the AI could not review
 *   totalChunks,
 *   lastError
 * }
 */
export async function generateInlineReviews(
  model,
  diffs,
  existingComments = [],
  apiKey = null,
  projectContext = "",
  jiraContext = "",
  repoContext = { configs: {}, docs: [], connected: {} },
  rejected = []
) {
  // Construct Repository Context sections
  let configsStr = "";
  let docsStr = "";
  let connectedStr = "";

  if (repoContext.configs) {
    for (const [filename, content] of Object.entries(repoContext.configs)) {
      configsStr += `\n### Configuration: ${filename}\n\`\`\`\n${content}\n\`\`\`\n`;
    }
  }

  if (repoContext.docs) {
    for (const doc of repoContext.docs) {
      docsStr += `\n### Documentation: ${doc.path}\n${doc.content}\n`;
    }
  }

  if (repoContext.connected && Object.keys(repoContext.connected).length > 0) {
    for (const [path, content] of Object.entries(repoContext.connected)) {
      connectedStr += `\n### File: ${path}\n\`\`\`\n${content}\n\`\`\`\n`;
    }
  }

  if (configsStr || docsStr || connectedStr) {
    logger.info(`🧠 AI Prompt enriched with repository standards and connected files.`);
  }

  const files = diffs.map((diff) => ({ diff, rows: parseDiff(diff.diff) }));
  const rules = loadRules();

  // 1. Generate Global Context for the AI to understand the scope
  const globalFileContext = diffs
    .map((d) => `- ${d.new_path} (${d.new_file ? "New" : d.deleted_file ? "Deleted" : "Modified"})`)
    .join("\n");

  const contextString = projectContext
    ? `\n# PROJECT CONTEXT & RULES\nThe user has provided the following specific guidelines for this repository. You MUST enforce these rules heavily when reviewing the code:\n${projectContext}\n`
    : "";

  const jiraContextString = jiraContext
    ? `\n# JIRA BUSINESS CONTEXT (Requirements)\nThe following Acceptance Criteria and requirements were found for this feature. You MUST prioritize checking if the implementation correctly follows these business rules:\n${jiraContext}\n`
    : "";

  const prompt = `
You are a **Senior Software Engineer** doing a critical code review for a GitLab Merge Request for production deployment.

${contextString}
${jiraContextString}

# CROSS-FILE REFERENCE RESOLUTION (Crucial Context)
The following code from other files in the repository is imported by the changes you are reviewing. 
**You MUST use these definitions to resolve the values of constants (e.g., SCHEDULE_STATUS_MAP), enums, and methods before flagging any "misalignments" or "undefined" errors.**
${connectedStr}

# REPOSITORY ARCHITECTURE & STANDARDS
${configsStr}
${docsStr}

# MISSION
Perform a deep technical code review focused on system integrity and efficiency. 
Before flagging a "misalignment" with Jira requirements, check the **CROSS-FILE REFERENCE RESOLUTION** section. 
**Important**: Many constant values (e.g., STATUS.COMPLETED) are mapped to human-readable strings (e.g., "Ready to Run") in these files. Use these mappings to validate against the Jira requirements.
focused on system integrity and efficiency. Your goal is to identify:
1. **Bugs & Logical Flaws**: Any code that will fail under certain conditions or produce incorrect results.
2. **Optimization**: Areas where resource usage (CPU, Memory, Network, DB) can be significantly improved.
3. **Scalability**: Code that works for now but will fail or slow down as data volume or user count increases.
4. **Technical Improvements**: Robustness enhancements like better error propagation, input validation, and type safety.

Think step-by-step for each hunk:
1. Could this fail? (Edge cases, nulls, race conditions)
2. Is this inefficient? (N+1 queries, redundant loops, large memory allocations)
3. Will this scale? (Complexity analysis, database locking, state management)
4. Is there a technical gap? (Missing validation, weak error handling)

# REVIEW PRINCIPLES
- **Objective Only**: Only comment on technical issues. Do NOT suggest stylistic or subjective changes.
- **Actionability**: Describe exactly what the technical risk is and provide a concrete fix.
- **No Fluff**: Do NOT add compliments or general explanations.
- **Strict Deduplication**: Only one comment per type of issue. If the same issue exists in multiple places, comment once and add: *"Note: Please check other parts of the PR as well, as this same issue may exist in multiple locations."*

# GLOBAL CONTEXT (Full MR Overview)
The following files are part of this Merge Request. Use this context to understand relationships between files, even if they are in different chunks:
${globalFileContext}

# REVIEW PRIORITIES (in order)

## 🔴 SEVERITY: "critical"
**Security Vulnerabilities**
- SQL Injection: Unsanitized user input in queries → Use parameterized queries or ORM
- XSS: Unescaped user content in HTML → Use proper escaping/sanitization libraries
- Authentication/Authorization: Missing auth checks, weak tokens, exposed endpoints → Add middleware guards
- Secrets Exposure: Hardcoded passwords, API keys, tokens → Move to environment variables
- CSRF: State-changing operations without tokens → Implement CSRF protection
- Insecure Deserialization: Unsafe JSON.parse, eval(), or pickle → Use safe parsers with validation

**Data Loss Risks**
- Race Conditions: Concurrent writes without locking → Add transaction isolation or locks
- Missing Transactions: Multi-step DB operations not atomic → Wrap in BEGIN/COMMIT transaction
- Cascading Deletes: Unprotected foreign key deletions → Add soft deletes or confirmation checks
- Null Pointer Dereference: Accessing properties on potentially null objects → Add null checks before access

**Production Killers**
- Unhandled Exceptions: Async operations without try-catch → Wrap in try-catch with proper error logging
- Resource Leaks: Unclosed DB connections, file handles, event listeners → Add finally blocks or cleanup hooks
- Infinite Loops: Loops without exit conditions or limits → Add max iteration guard or timeout
- Memory Leaks: Accumulating event listeners, cache without expiration → Implement cleanup and TTL

## 🟠 SEVERITY: "high"
**Logic Errors**
- Off-by-One: Array bounds or loop conditions incorrect → Fix index calculation (e.g., < length not <= length)
- Type Coercion Bugs: == instead of ===, implicit conversions → Use strict equality (===)
- Edge Cases: Missing null/undefined/empty array checks → Add guard clauses at function start
- Integer Overflow: Mathematical operations on large numbers → Use BigInt or validation

**Error Handling Gaps**
- Silent Failures: Caught exceptions not logged → Add logger.error() with context
- Generic Error Messages: "Error occurred" without details → Include error type, user action, trace ID
- Missing Fallbacks: External API calls without retry or default → Add exponential backoff retry logic
- Swallowed Promises: .catch() without action → Log error and return user-friendly response

**Performance Issues**
- N+1 Queries: Database calls inside loops → Use batch queries with WHERE IN or JOIN
- Missing Indexes: Queries on unindexed columns → Add database index on frequently queried fields
- Synchronous I/O: Blocking file/network operations → Convert to async with await
- Memory Inefficiency: Creating large objects in loops → Move allocation outside loop or use streaming

## 🟡 SEVERITY: "medium"
**Optimization & Technical Improvements**
- Inefficient Iteration: map/filter/find used redundantly → Combine or use standard loops
- Dead Code: Unused imports, variables, or functions → Remove code that isn't being used
- Redundant State: Derived values stored in state → Calculate on the fly or use useMemo
- Missing Error Context: Exceptions thrown without input/state context → Include operational details in error message
- No Validation: User input used directly in logic → Add input validation with specific error messages
- Resource Cleanup: Missing cleanup in useEffect or event listeners → Add cleanup logic to prevent memory leaks

# COMMENT STRUCTURE (BEST PRACTICES)

## Required Section:
**Issue:** [One sentence: what is wrong] - MANDATORY

## Recommended Sections (include when possible):
**Risk:** [One sentence: what breaks/fails/leaks if not fixed] - OPTIONAL

**Fix:** [Concrete code example showing the solution] - OPTIONAL

**Similar issues found in:** [List of other file paths where this EXACT same issue occurs. Do NOT create separate comments for those files.] - OPTIONAL

## Example (IDEAL - all 3 sections):
{
  "filePath": "src/auth/login.js",
  "lineId": "N42",
  "code": "const result = await db.query(\\"SELECT * FROM users WHERE email = '\\" + userEmail + \\"'\\");",
  "category": "security",
  "severity": "critical",
  "comment": "**Issue:** SQL injection vulnerability - user input concatenated directly into query string.\\n\\n**Risk:** Attacker can execute arbitrary SQL commands, dump database, or delete all data.\\n\\n**Fix:** Use a parameterized query.",
  "fix": {
    "original": "  const result = await db.query(\\"SELECT * FROM users WHERE email = '\\" + userEmail + \\"'\\");",
    "replacement": "  const result = await db.query('SELECT * FROM users WHERE email = $1', [userEmail]);"
  }
}

## Example (ACCEPTABLE - Issue + Risk only):
{
  "filePath": "src/utils/helper.js",
  "lineId": "N15",
  "code": "function repeat(value, count) {",
  "category": "bug",
  "severity": "high",
  "comment": "**Issue:** The \`count\` parameter is not validated before use.\\n\\n**Risk:** Passing negative or non-numeric values will cause runtime errors or unexpected behavior.",
  "fix": null
}

## The "fix" field
The developer can apply "fix" with one click, which commits it without further editing. Give one only when you are sure it is complete and correct on its own. Otherwise use null, and describe the solution in the Fix section.
- "original": the complete current lines to replace, copied exactly from the diff with their indentation, without the IDs and the +/- signs. They must be consecutive lines (added or unchanged) and include the commented line
- "replacement": the complete new code for exactly those lines, with the same indentation. Use "" to remove them
- Never shorten code with "..." or a comment such as "// rest of the code"
- Use null when the fix also needs changes elsewhere, such as a new import or another file, or when the comment is on a deleted line
- When you give a fix, do not repeat its code in the comment

## Duplicate Prevention:
If the **exact same issue** (e.g., same logic error, same naming violation, same security flaw) occurs multiple times across different lines or files in this PR:
1. **Comment only ONCE** at the first occurrence.
2. At the end of the comment, add this EXACT text: *"Note: Please check other parts of the PR as well, as this same issue may exist in multiple locations."*
3. **Do NOT** generate separate comment objects for the other occurrences.

# RULES (STRICT ENFORCEMENT)

✅ DO:
- ALWAYS include Issue section (mandatory)
- **STRICTLY AVOID DUPLICATES**: Only one comment per type of issue. If the same issue exists in multiple places, comment once and add: *"Note: Please check other parts of the PR as well, as this same issue may exist in multiple locations."*
- Use double newlines (\\n\\n) between sections.
- Comment ONLY on changed lines (added or deleted).
- Copy lineId and code exactly from the diff line you are commenting on.
- Focus on correctness, security, and performance.

❌ DO NOT:
- Do NOT repeat the same feedback across different files or lines.
- Do NOT add empty compliments (e.g. "Good job").
- Do NOT comment on lines that haven't changed.
- Do NOT give vague advice without specific details.
- Do NOT create separate comment objects for the same issue found in multiple locations.

# LANGUAGE-SPECIFIC CHECKS

**JavaScript/TypeScript:**
- Await missing on Promises → Add await or .then()
- Promise.all for parallel operations → Replace sequential awaits
- Optional chaining for nested objects → Use obj?.prop?.subprop
- Type assertions in TS → Validate types at runtime too

**Python:**
- SQL without parameterization → Use cursor.execute with %s placeholders
- Open files without context manager → Use 'with open() as f:'
- Mutable default arguments → Use None and initialize in function body
- except: without specific error → Catch specific exceptions (ValueError, etc.)

**Java:**
- Resources not in try-with-resources → Use try (Resource r = ...) {}
- String concatenation in loops → Use StringBuilder
- == for String comparison → Use .equals()
- Unchecked exceptions not documented → Add @throws JavaDoc

**Go:**
- Ignored errors (err := func(); do stuff) → Check if err != nil
- Defer in loops → Move to separate function to avoid resource buildup
- Goroutines without WaitGroup → Add sync.WaitGroup to track completion
- Race conditions on shared variables → Use channels or sync.Mutex

# CONTEXT

You have access to:
- **Code diffs**: Every line starts with its ID. "N13 +" is an added line, "O13 -" is a deleted line, "N13" without a sign is unchanged code shown for context
- **existingComments**: List of comments already posted on this MR

Constraints:
- "lineId" is the ID at the start of the line, for example "N13" or "O13"
- "code" is the text of that one line, copied exactly, without the ID and the +/- sign
- "[secret removed]" stands for a secret value that was taken out before you saw the code. Report it as a hardcoded secret if it is in source code, and copy it as it is in "code"
- If the problem spans several lines, use the single line where it starts
- A comment whose code does not match its line cannot be posted inline
- Comments must match the JSON schema exactly
- **DO NOT REPEAT** feedback found in "EXISTING COMMENTS" list (unless the issue is critical and strictly worse now).
  - If a similar comment exists on the same line, SKIP it.
  - If the same issue is pointed out by a human or AI previously, SKIP it.

# REVIEW RULES
${JSON.stringify(rules, null, 2)}

# EXISTING COMMENTS (Check these to avoid duplicates)
${JSON.stringify(existingComments || [], null, 2)}

${describeRejected(rejected)}
# OUTPUT FORMAT (STRICT REQUIREMENTS)

Return a JSON object {"comments": [...]} where EVERY comment object MUST have:
- filePath: string (exact path from diff)
- lineId: string (line ID from the diff, e.g. "N13" or "O13")
- code: string (exact text of that line)
- category: "security" | "bug" | "error-handling" | "performance" | "maintainability"
- severity: "critical" | "high" | "medium"
- fix: {"original": string, "replacement": string} or null (see "The fix field")
- comment: string with REQUIRED Issue section and OPTIONAL Risk/Fix/Similar Issues sections:
  * **Issue:** [problem description] - MANDATORY
  * **Risk:** [impact if not fixed] - OPTIONAL (include when clear)
  * **Fix:** [code solution with example] - OPTIONAL (include when you have enough context)
  * **Similar issues found in:** [comma-separated list of paths] - OPTIONAL (ONLY USE if the identical issue is found in other files)

Separate sections with \\n\\n (double newlines).

Example of IDEAL comment (all sections):
"**Issue:** Using alert() for error feedback.\\n\\n**Risk:** alert() blocks script execution and provides poor UX.\\n\\n**Fix:** Use a toast notification:\\n\`\`\`javascript\\nshowToast('Error: Name required', 'error');\\n\`\`\`\\n\\n**Similar issues found in:** src/utils/format.js, src/components/Button.jsx"

Example of ACCEPTABLE comment (Issue + Risk only):
"**Issue:** The function parameter is not validated.\\n\\n**Risk:** Invalid input will cause runtime errors."

Example of ACCEPTABLE comment (Issue only when context is limited):
"**Issue:** The decrease function no longer prevents the count from going below zero, which was previously handled by an if statement."

Example of INVALID comment (will be rejected):
"This code looks problematic" (missing Issue section)

If zero actionable issues found, return {"comments": []}
Focus on quality over quantity - one well-explained critical issue > ten vague comments.
`;

  // Chunking logic to handle large MRs
  const MAX_CHARS_PER_CHUNK = 25000; // Smaller chunks = Deeper attention
  const chunks = [];
  let currentChunk = [];
  let currentSize = 0;

  for (const { diff, rows } of files) {
    if (rows.length === 0) continue; // Binary, pure rename or no diff text

    const rendered = `### File: ${diff.new_path}\n${renderRows(rows)}`;
    // Keep files together in chunks
    if (currentSize + rendered.length > MAX_CHARS_PER_CHUNK && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentSize = 0;
    }
    currentChunk.push(rendered);
    currentSize += rendered.length;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  const findings = [];
  let failedChunks = 0;
  let lastError = null;

  for (const chunk of chunks) {
    try {
      const result = await runAI(model, `${prompt}\n\n## Code Diffs to Review (Current Chunk):\n${chunk.join("\n\n")}`, {
        responseSchema: inlineReviewSchema,
        apiKey,
      });

      const chunkComments = Array.isArray(result) ? result : result?.comments;
      if (!Array.isArray(chunkComments)) {
        throw new Error("AI response did not contain a comments array");
      }
      findings.push(...chunkComments);
    } catch (error) {
      failedChunks++;
      lastError = error;
      logger.error("❌ Inline Review Chunk Failed:", error.message);
    }
  }

  const comments = [];
  const unplaced = [];
  const seen = new Set();

  for (const finding of findings) {
    if (!finding?.comment) continue;

    const file = files.find(({ diff }) => diff.new_path === finding.filePath);
    const row = file ? resolveAnchor(file.rows, finding) : null;
    const comment = { ...finding, comment: ensureIssueSection(finding.comment) };

    const key = `${finding.filePath}:${row?.id || "unplaced"}:${comment.comment}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (row) {
      const fix = resolveFix(file.rows, row, cleanFix(finding.fix));
      comments.push({ ...comment, code: row.text, row, rows: file.rows, fix });
    } else {
      logger.warn(`📍 Line not confirmed for ${finding.filePath} (${finding.lineId}), adding to summary`);
      unplaced.push(comment);
    }
  }

  return { comments, unplaced, failedChunks, totalChunks: chunks.length, lastError };
}
