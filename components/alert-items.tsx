"use client";

import { useState } from "react";

const field =
  "mt-1 w-full rounded-full border-2 border-[#e8dfd2] bg-white px-4 py-3 text-base text-ink outline-none";

export function AlertItems({ presetBrand = "" }: { presetBrand?: string }) {
  const [rows, setRows] = useState(1);
  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-extrabold">Items you own</legend>
      <p className="text-[15px]">
        Brand and product name are required. Leave the row blank if you only want categories.
      </p>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="grid gap-2 rounded-2xl bg-white/70 p-3">
          <div>
            <label htmlFor={`item-brand-${index}`} className="text-sm font-extrabold">
              Brand
            </label>
            <input
              id={`item-brand-${index}`}
              name="itemBrand"
              type="text"
              maxLength={60}
              autoComplete="off"
              defaultValue={index === 0 ? presetBrand : ""}
              className={field}
            />
          </div>
          <div>
            <label htmlFor={`item-product-${index}`} className="text-sm font-extrabold">
              Product name
            </label>
            <input
              id={`item-product-${index}`}
              name="itemProduct"
              type="text"
              maxLength={80}
              autoComplete="off"
              className={field}
            />
          </div>
          <div>
            <label htmlFor={`item-model-${index}`} className="text-sm font-extrabold">
              Model number <span className="font-bold text-muted">(optional)</span>
            </label>
            <input
              id={`item-model-${index}`}
              name="itemModel"
              type="text"
              maxLength={40}
              autoComplete="off"
              aria-describedby={`item-model-help-${index}`}
              className={field}
            />
            <p id={`item-model-help-${index}`} className="mt-1 text-sm">
              A model number gives better matching. It is printed on the product or the box.
            </p>
          </div>
        </div>
      ))}
      {rows < 20 ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-full border-2 border-blue px-4 font-extrabold text-blue"
          onClick={() => setRows((count) => Math.min(20, count + 1))}
        >
          Add another item
        </button>
      ) : null}
    </fieldset>
  );
}
