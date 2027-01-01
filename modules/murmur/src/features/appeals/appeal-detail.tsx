import { DetailHeader } from "@luminyra/console/detail-header";
import { moreLink } from "@luminyra/console/overview";
import { Section } from "@luminyra/console/section";
import { When } from "@luminyra/console/when";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Answer } from "@/components/act";
import { Content, OpenFirst, Unread } from "@/components/content";
import { detailColumns, Unopened } from "@/components/detail";
import { Unsaid } from "@/components/excerpt";
import { History } from "@/components/history";
import { AnswerPill, Audience, subjectIcon } from "@/components/marks";
import { Notice } from "@/components/notices";
import { Operator } from "@/components/operator";
import { Person } from "@/components/person";
import { Record } from "@/components/record";
import { useMayChange } from "@/context/session";
import { useOpenedAppeal } from "@/hooks/use-opened";

const route = getRouteApi("/apps/$app/appeals/$appeal");

export function AppealDetail() {
  const { app, appeal: id } = route.useParams();
  return <Page key={id} app={app} id={id} />;
}

// Page is one appeal: what its author says, what was taken down and why, what
// else is known of them, and for an admin the ways to answer.
function Page({ app, id }: { app: string; id: string }) {
  const { t } = useTranslation();
  const admin = useMayChange();
  const opened = useOpenedAppeal(app, id);
  const a = opened.data;
  if (!a) return <Unopened of={opened} id={id} name={t("appeals.one")} />;
  const comment = a.subject === "SUBJECT_COMMENT";
  const { takedown: down, answer } = a;
  return (
    <>
      <DetailHeader
        name={t(comment ? "appeals.ofComment" : "appeals.ofPost")}
        icon={subjectIcon(a.subject)}
        status={<AnswerPill answer={answer} />}
        actions={admin && !answer && !opened.shut && <Answer app={app} of={a} />}
        label={t("appeals.facts")}
        facts={[
          [t("common.author"), <Person key="author" app={app} id={a.author} />],
          [t("appeals.at"), <When key="at" value={a.createTime} />],
          [t("common.audience"), <Audience key="audience" of={a.content} whole />],
          [t("appeals.downFor"), <span key="reason" className="[overflow-wrap:anywhere]">{down.reason || "—"}</span>],
          [t("appeals.downBy"), <Operator key="by" id={down.actorId} kind={down.actor === "ACTOR_BACKEND" ? "service" : "user"} />],
          [t("appeals.downAt"), <When key="down" value={down.time} />],
        ]}
      />
      {answer && (
        <Notice label={t("appeals.outcome")}>
          <p>{t("appeals.answeredBy")} <Operator id={answer.actorId} kind="user" /> · <When value={answer.time} /></p>
          <p className="text-muted-foreground">{t("appeals.replied", { reply: answer.reply })}</p>
        </Notice>
      )}
      <div className={detailColumns}>
        <div>
          <Section title={t("appeals.says")} description={t("appeals.saysHint")}>
            {opened.shut ? <p className="text-sm text-muted-foreground">{t("appeals.saysShut")}</p> : a.withheld !== "WITHHELD_UNSPECIFIED" ? <p className="text-sm"><Unsaid why={a.withheld} /></p> : <p className="max-w-3xl text-[0.9375rem] leading-7 [overflow-wrap:anywhere] whitespace-pre-wrap">{a.text}</p>}
          </Section>
          <Section title={t("appeals.copy")} description={t("appeals.copyHint")} action={comment ? <Link to="/apps/$app/comments/$comment" params={{ app, comment: a.commentId }} className={moreLink}>{t("appeals.toComment")}</Link> : <Link to="/apps/$app/posts/$post" params={{ app, post: a.postId }} className={moreLink}>{t("appeals.toPost")}</Link>}>
            {opened.shut ? <OpenFirst of={opened} label={t("opening.open")}>{t("opening.appeal")}</OpenFirst> : <Content of={a} />}
            <Unread of={opened} />
            <p className="text-xs text-muted-foreground">{t("cases.written")} <When value={a.subjectCreateTime} /></p>
          </Section>
        </div>
        <div>
          <Record app={app} user={a.author} />
          <History app={app} id={id} />
        </div>
      </div>
    </>
  );
}
