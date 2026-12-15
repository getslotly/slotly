// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DeletionRequestReviewButton({ id }: { id: string }) {
  const router = useRouter();
  const [reviewing, setReviewing] = useState(false);

  async function review() {
    setReviewing(true);
    await fetch(`/api/admin/deletion-requests/${id}/review`, {
      method: "POST",
    });
    setReviewing(false);
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={review} disabled={reviewing}>
      {reviewing ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <CheckCircle2 className="h-4 w-4" />
      )}
      Mark reviewed
    </Button>
  );
}
