"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../client";
import { unwrap } from "../errors";
import type { components } from "../schema";

export type TargetSummary = components["schemas"]["TargetSummary"];
export type TargetView = components["schemas"]["TargetView"];
export type RequiredSkill = components["schemas"]["RequiredSkillView"];
export type SkillEvidence = components["schemas"]["SkillEvidenceView"];
export type ResumeResult = components["schemas"]["ResumeResult"];
export type GapRow = components["schemas"]["GapRowView"];
export type Mirror = components["schemas"]["MirrorView"];
export type Readiness = components["schemas"]["ReadinessView"];

/** A target still being worked on refreshes itself; READY / FAILED don't. */
export function isWorking(status: string | undefined): boolean {
  return status === "RESEARCHING" || status === "EXTRACTING";
}

export function useTargets() {
  return useQuery({
    queryKey: ["skill-targets"],
    queryFn: async () => unwrap(await api.GET("/api/v1/skills/targets")),
    refetchInterval: (q) => ((q.state.data?.items ?? []).some((t) => isWorking(t.status)) ? 5000 : false),
  });
}

export function useTarget(id: string) {
  return useQuery({
    queryKey: ["skill-target", id],
    queryFn: async () => unwrap(await api.GET("/api/v1/skills/targets/{id}", { params: { path: { id } } })),
    refetchInterval: (q) => (isWorking(q.state.data?.status) ? 4000 : false),
  });
}

export function useCreateTarget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (roleName: string) => unwrap(await api.POST("/api/v1/skills/targets", { body: { roleName } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["skill-targets"] }),
  });
}

export function useDeleteTarget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE("/api/v1/skills/targets/{id}", { params: { path: { id } } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["skill-targets"] }),
  });
}

export function useRetryTarget(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/v1/skills/targets/{id}/retry", { params: { path: { id } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["skill-target", id] });
      void qc.invalidateQueries({ queryKey: ["skill-targets"] });
    },
  });
}

/** rating null = "Not at all" (the row is removed, SCHEMA §13 S-8). */
export function useRateSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ skillId, rating }: { skillId: string; rating: number | null }) =>
      rating == null
        ? unwrap(await api.DELETE("/api/v1/skills/{skillId}/rating", { params: { path: { skillId } } }))
        : unwrap(await api.PUT("/api/v1/skills/{skillId}/rating", { params: { path: { skillId } }, body: { rating } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["skill-target"] }),
  });
}

export function useUploadResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return unwrap(
        await api.POST("/api/v1/skills/resume", {
          body: { file: "" },
          bodySerializer: () => form,
        }),
      );
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["skill-target"] }),
  });
}
