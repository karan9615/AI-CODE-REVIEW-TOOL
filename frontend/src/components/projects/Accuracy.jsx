import React, { useState } from "react";
import { useProject } from "./ProjectLayout";
import { PageTitle } from "../common/PageTitle";
import { Inline } from "../review/CommentText";
import { Button } from "../ui/Button";
import { useModels } from "../../context/ModelsContext";
import { useToast } from "../../context/ToastContext";
import { usePageTitle } from "../../hooks/usePageTitle";
import { VERDICTS, countByModel, forgetRejection, readFeedback, rejectedFindings } from "../../utils/feedback";
import { paths } from "../../utils/paths";
import { plural, timeAgo } from "../../utils/text";

const ENOUGH = 20; // Below this, one or two decisions change the percentage a lot
const PAGE = 25;

function Share({ count, total }) {
  return (
    <td className="px-2 py-3 text-right tabular-nums last:pr-4 sm:whitespace-nowrap sm:px-4">
      <span className="font-medium">{Math.round((count / total) * 100)}%</span>
      <span className="block text-[13px] text-muted sm:ml-2 sm:inline sm:text-sm">{count}</span>
    </td>
  );
}

/** How often the AI's findings were worth posting, and which ones were rejected. */
export function Accuracy() {
  const project = useProject();
  const { models } = useModels();
  const toast = useToast();
  const [entries, setEntries] = useState(() => readFeedback(project.id));
  const [rejected, setRejected] = useState(() => rejectedFindings(project.id));
  const [visible, setVisible] = useState(PAGE);
  usePageTitle(`Accuracy in ${project.name}`);

  const rows = countByModel(entries);
  const nameOf = (key) => models.find((m) => m.value === key)?.label || key || "Unknown model";

  const forget = (key) => {
    if (!forgetRejection(project.id, key)) return toast.error("This browser is blocking storage. Nothing was changed.");
    setEntries(readFeedback(project.id));
    setRejected(rejectedFindings(project.id));
  };

  return (
    <div>
      <PageTitle title="Accuracy">
        <p className="max-w-prose leading-6">
          How often the AI was worth listening to in {project.name}, counted from what you decide on each finding. These
          numbers are saved in this browser only, so they do not include your team&apos;s decisions.
        </p>
      </PageTitle>

      {rows.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="mb-4 text-muted">
            No decisions yet. Review a merge request, then post a finding or mark it as wrong.
          </p>
          <Button to={paths.mrs(project.id)}>Go to merge requests</Button>
        </div>
      ) : (
        <>
          <div className="card overflow-x-auto" tabIndex={0} role="group" aria-label="Decisions per AI model">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-line text-[13px] text-muted">
                  <th scope="col" className="px-4 py-3 text-left align-bottom font-medium sm:px-5">
                    AI model
                  </th>
                  {[VERDICTS.posted, VERDICTS.minor, VERDICTS.wrong].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="px-2 py-3 text-right align-bottom font-medium last:pr-4 sm:px-4"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.model}>
                    <th scope="row" className="px-4 py-3 text-left font-normal sm:px-5">
                      <span className="font-medium">{nameOf(row.model)}</span>
                      <span className="block text-[13px] text-muted">
                        {plural(row.total, "decision")}
                        {row.total < ENOUGH && ", too few to judge it by"}
                      </span>
                    </th>
                    <Share count={row.posted} total={row.total} />
                    <Share count={row.minor} total={row.total} />
                    <Share count={row.wrong} total={row.total} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rejected.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-semibold">Findings you rejected</h2>
              <p className="mb-4 mt-1 max-w-prose leading-6 text-muted">
                These stay hidden until that line of code changes. The AI also gets the newest ones as examples of what
                not to raise. Forget one if you rejected it by mistake.
              </p>
              <ul className="card divide-y divide-line">
                {rejected.slice(0, visible).map((entry) => (
                  <li key={entry.key} className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
                    <div className="min-w-0">
                      <p className="max-w-prose break-words font-medium leading-6">
                        <Inline text={entry.issue || "No description"} />
                      </p>
                      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted">
                        <span className="break-all font-mono">{entry.filePath}</span>
                        <span>{VERDICTS[entry.verdict]}</span>
                        <span>{timeAgo(entry.at)}</span>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="quiet"
                      aria-label={`Forget: ${entry.issue}`}
                      onClick={() => forget(entry.key)}
                    >
                      Forget
                    </Button>
                  </li>
                ))}
              </ul>
              {rejected.length > visible && (
                <div className="mt-5 text-center">
                  <Button variant="secondary" onClick={() => setVisible(visible + PAGE)}>
                    Show more
                  </Button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
