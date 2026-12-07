import type { ReactNode } from "react";
import type { Metadata } from "next";
import { InnerPage } from "@/components/chrome";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <Prose title="About KidRecall" description="KidRecall is a free lookup for US baby and kids' product recalls.">
      <p>
        KidRecall helps a parent check whether a car seat, crib, stroller, toy, or other kids&apos; product shows up in an official US recall. It is free. It is not a store, and it does not sell products.
      </p>
      <p>
        Recall text comes from the U.S. CPSC and, for child car seats, the U.S. NHTSA. KidRecall writes a short &quot;what to do now&quot; line from the official remedy and links to the official notice. CPSC product safety warnings are listed too, and they are not recalls.
      </p>
      <p>
        The High and Medium labels are KidRecall&apos;s own, based on the hazard wording. They are not a government rating.
      </p>
    </Prose>
  );
}

export function Prose({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        <p className="mt-3 text-[17px] text-muted">{description}</p>
        <div className="mt-6 space-y-4 text-[17px] leading-relaxed">{children}</div>
      </article>
    </InnerPage>
  );
}
