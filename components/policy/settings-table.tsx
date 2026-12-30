/** The five settings: what applies now and, next to it, what the draft would change. */
import { Table, Td, Th } from "@/components/table";
import { SETTINGS } from "@/lib/client/policy-words";
import type { PolicyVersionView } from "@/lib/views";

const SOURCE = { policy: "From your policy", default: "Default" };

export function SettingsTable({ live, draft }: { live: PolicyVersionView; draft?: PolicyVersionView }) {
  return (
    <Table label={draft ? "Settings now and in the draft" : "Settings that apply now"}>
      <thead>
        <tr><Th>Setting</Th><Th>Now</Th>{draft && <Th>In the draft</Th>}</tr>
      </thead>
      <tbody>
        {SETTINGS.map(({ key, name, value }) => {
          const isChanged = draft && value(draft.settings) !== value(live.settings);
          return (
            <tr key={key}>
              <Td className="sm:w-1/2">{name}</Td>
              <Td>
                <span className={draft ? "" : "font-medium"}>{value(live.settings)}</span>
                {!draft && <span className="block text-xs text-ink-soft">{SOURCE[live.from[key]]}</span>}
              </Td>
              {draft && (
                <Td>
                  <span className={isChanged ? "font-medium" : "text-ink-soft"}>{isChanged ? value(draft.settings) : "No change"}</span>
                  <span className="block text-xs text-ink-soft">{SOURCE[draft.from[key]]}</span>
                </Td>
              )}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
