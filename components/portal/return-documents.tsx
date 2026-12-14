"use client";

import { type ReactNode } from "react";
import { useSavedState } from "@/hooks/use-saved-state";
import { ServiceWorkPanel, type ServiceWorkView } from "@/components/portal/service-work-panel";
import type { ServiceCard } from "@/lib/service-cards";
import { ReturnWorkerCard, type ReturnWorker } from "@/components/portal/return-worker";
import { StageChecklist } from "@/components/portal/stage-checklist";
import { ReturnPanelFade } from "@/components/return-workspace/panel-fade";
import { Tabs, TabsIndicator, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { clientStageDetail, type ClientProgress, type ClientStage } from "@/lib/client-home";

const documentTabs = ["need", "review", "complete"] as const;
type DocumentTab = (typeof documentTabs)[number];

const labels: Record<DocumentTab, string> = {
  need: "Need files",
  review: "Under review",
  complete: "Complete",
};

function isDocumentTab(value: unknown): value is DocumentTab {
  return typeof value === "string" && documentTabs.some((tab) => tab === value);
}

function DocumentBody({
  returnId,
  defaultTab,
  heading,
  canceled = false,
  stage,
  signed = false,
  progress,
  summary,
  worker,
  cancel,
  payment,
  finished = null,
  counts,
  panels,
  intake = null,
  work = [],
  cards = [],
  taxReturn = true,
}: {
  returnId: string;
  defaultTab: DocumentTab;
  heading: string;
  canceled?: boolean;
  stage: ClientStage;
  signed?: boolean;
  progress: ClientProgress;
  summary: string;
  worker: ReturnWorker;
  cancel: ReactNode;
  payment: ReactNode;
  finished?: ReactNode;
  counts: Record<DocumentTab, number>;
  panels: Record<DocumentTab, ReactNode>;
  intake?: ReactNode;
  work?: ServiceWorkView[];
  cards?: ServiceCard[];
  taxReturn?: boolean;
}) {
  const [tab, setTab] = useSavedState<DocumentTab>(`view:portal-tab:${returnId}`, defaultTab, isDocumentTab);

  if (canceled) {
    return (
      <div className="grid min-w-0 gap-3">
        <h2 className="font-serif text-2xl">{heading}</h2>
        <ServiceWorkPanel items={work} taxReturn={taxReturn} cards={cards} />
        <p className="max-w-2xl text-sm text-muted-foreground">
          You cancelled this return. The firm can see it as canceled. File this year and type again whenever you want to pick it back up.
        </p>
        <ReturnWorkerCard worker={worker} returnId={returnId} />
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <StageChecklist steps={progress.steps} focus={progress.focus} />
      <ServiceWorkPanel items={work} taxReturn={taxReturn} cards={cards} />
      <p className="max-w-2xl text-sm text-muted-foreground">{clientStageDetail(stage, signed)}</p>
      <ReturnWorkerCard worker={worker} returnId={returnId} />
      {payment}
      {finished}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="font-serif text-2xl">{heading}</h2>
          {intake ? null : <p className="text-sm text-muted-foreground">{summary}</p>}
        </div>
        {cancel}
      </div>
      {intake ?? <DocumentTabs tab={tab} setTab={setTab} counts={counts} panels={panels} />}
    </div>
  );
}

function DocumentTabs({
  tab,
  setTab,
  counts,
  panels,
}: {
  tab: DocumentTab;
  setTab: (tab: DocumentTab) => void;
  counts: Record<DocumentTab, number>;
  panels: Record<DocumentTab, ReactNode>;
}) {
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        if (isDocumentTab(value)) setTab(value);
      }}
      className="gap-5"
    >
      <TabsList variant="line" className="relative h-9 w-full max-w-full justify-start gap-1 overflow-x-auto">
        {documentTabs.map((item) => (
          <TabsTrigger key={item} value={item} className="shrink-0 after:hidden">
            {labels[item]}
            <span className="text-muted-foreground">{counts[item]}</span>
          </TabsTrigger>
        ))}
        <TabsIndicator />
      </TabsList>
      <ReturnPanelFade panel={tab} mode="wait">
        {panels[tab]}
      </ReturnPanelFade>
    </Tabs>
  );
}

export function ReturnDocuments({
  returnId,
  defaultTab,
  heading,
  canceled = false,
  stage,
  signed = false,
  progress,
  summary,
  worker,
  cancel,
  payment = null,
  finished = null,
  counts,
  panels,
  intake = null,
  work = [],
  cards = [],
  taxReturn = true,
}: {
  returnId: string;
  defaultTab: DocumentTab;
  heading: string;
  canceled?: boolean;
  stage: ClientStage;
  signed?: boolean;
  progress: ClientProgress;
  summary: string;
  worker: ReturnWorker;
  cancel: ReactNode;
  payment?: ReactNode;
  finished?: ReactNode;
  counts: Record<DocumentTab, number>;
  panels: Record<DocumentTab, ReactNode>;
  intake?: ReactNode;
  work?: ServiceWorkView[];
  cards?: ServiceCard[];
  taxReturn?: boolean;
}) {
  return (
    <ReturnPanelFade panel={returnId} mode="wait">
      <DocumentBody key={returnId} returnId={returnId} defaultTab={defaultTab} heading={heading} canceled={canceled} stage={stage} signed={signed} progress={progress} summary={summary} worker={worker} cancel={cancel} payment={payment} finished={finished} counts={counts} panels={panels} intake={intake} work={work} cards={cards} taxReturn={taxReturn} />
    </ReturnPanelFade>
  );
}
