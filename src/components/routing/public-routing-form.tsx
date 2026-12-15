// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type RoutingQuestion = {
  label: string;
  type: "text" | "email" | "select";
  required: boolean;
  options?: string[];
};

type RoutingRule = {
  questionLabel: string;
  operator: "equals" | "not_equals" | "contains" | "starts_with";
  value: string;
  targetEventTypeId: string;
};

export function PublicRoutingForm({
  routingFormId,
  questions,
  routingRules,
  routeTargets,
  fallbackEventTypeId,
  targetHref,
}: {
  routingFormId: string;
  questions: RoutingQuestion[];
  routingRules: RoutingRule[];
  routeTargets: Record<string, string>;
  fallbackEventTypeId: string;
  targetHref: string;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const matchedRuleIndex = routingRules.findIndex((rule) => {
      const answer = answers[rule.questionLabel]?.trim().toLowerCase() ?? "";
      const expected = rule.value.trim().toLowerCase();
      if (rule.operator === "contains") return answer.includes(expected);
      if (rule.operator === "not_equals") return answer !== expected;
      if (rule.operator === "starts_with") return answer.startsWith(expected);
      return answer === expected;
    });
    const matchedRule =
      matchedRuleIndex >= 0 ? routingRules[matchedRuleIndex] : null;
    const targetEventTypeId = matchedRule?.targetEventTypeId ?? fallbackEventTypeId;
    const redirectHref = routeTargets[targetEventTypeId] ?? targetHref;

    await fetch("/api/routing-forms/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        routingFormId,
        targetEventTypeId,
        matchedRuleIndex: matchedRule ? matchedRuleIndex : null,
        answers,
        referrer: document.referrer || null,
      }),
    }).catch(() => null);

    window.location.href = redirectHref;
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      {questions.map((question, index) => {
        const id = `question-${index}`;
        return (
          <div key={`${question.label}-${index}`} className="space-y-2">
            <Label htmlFor={id}>{question.label}</Label>
            {question.type === "select" ? (
              <select
                id={id}
                required={question.required}
                value={answers[question.label] ?? ""}
                onChange={(event) =>
                  setAnswers((current) => ({
                    ...current,
                    [question.label]: event.target.value,
                  }))
                }
                className="h-10 w-full rounded-md border border-[#DCE8FF] bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#315CF6]/20"
              >
                <option value="">Select one</option>
                {(question.options ?? []).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id={id}
                type={question.type === "email" ? "email" : "text"}
                required={question.required}
                value={answers[question.label] ?? ""}
                onChange={(event) =>
                  setAnswers((current) => ({
                    ...current,
                    [question.label]: event.target.value,
                  }))
                }
              />
            )}
          </div>
        );
      })}

      <Button type="submit" className="w-full">
        Continue to times
        <ArrowRight className="h-4 w-4" />
      </Button>
    </form>
  );
}
