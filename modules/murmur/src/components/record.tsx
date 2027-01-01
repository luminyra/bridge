import { ErrorAlert } from "@luminyra/console/error-alert";
import { Facts } from "@luminyra/console/facts";
import { moreLink } from "@luminyra/console/overview";
import { List, Section } from "@luminyra/console/section";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { count, int, upTo } from "@/lib/format";
import { activityQuery } from "@/lib/queries";

// Record is what else is known of the author of what a page is about, in numbers.
export function Record({ app, user }: { app: string; user: string }) {
  const { t } = useTranslation();
  const q = useQuery(activityQuery(app, user));
  const a = q.data;
  const number = (v: string | undefined, bad?: boolean) => <span className={`font-medium tabular-nums ${bad && int(v) ? "text-destructive" : ""}`}>{upTo(v)}</span>;
  const gone = int(a?.takenDownPostCount) + int(a?.takenDownCommentCount);
  return (
    <Section flush={!a} title={t("cases.author")} action={<Link to="/apps/$app/users/$user" params={{ app, user }} className={moreLink}>{t("cases.wholeRecord")}</Link>}>
      {q.error && !a ? (
        <ErrorAlert error={q.error} className="m-4 w-auto sm:m-5" />
      ) : !a ? (
        <List loading />
      ) : (
        <Facts
          align="end"
          items={[
            [t("users.posts"), number(a.postCount)],
            [t("users.comments"), number(a.commentCount)],
            [t("users.down"), <span key="down" className={`font-medium tabular-nums ${gone ? "text-destructive" : ""}`}>{count(gone)}</span>],
            [t("users.openCases"), number(a.openCaseCount)],
            [t("users.settledCases"), number(a.settledCaseCount)],
          ]}
        />
      )}
    </Section>
  );
}
