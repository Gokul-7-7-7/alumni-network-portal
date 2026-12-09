import { useState } from "react";
import type { CampusNotice } from "../store/types";

interface NoticeBannerProps {
  notices: CampusNotice[];
}

export function NoticeBanner({ notices }: NoticeBannerProps) {
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  if (!notices || notices.length === 0) return null;

  const latest = notices[0];
  if (dismissedId === latest.id) return null;

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-[8px] px-4 py-3 flex items-start justify-between gap-3">
      <div>
        <div className="text-[13px] font-semibold text-blue-700">
          Campus Notice: {latest.title}
        </div>
        <div className="text-[12px] text-gray-600 mt-0.5">{latest.message}</div>
      </div>
      <button
        type="button"
        onClick={() => setDismissedId(latest.id)}
        className="h-[30px] px-3 rounded-[6px] bg-white hover:bg-gray-50 border border-gray-200 text-gray-900 text-[12px] font-semibold leading-4 cursor-pointer shrink-0 transition-colors"
      >
        Dismiss
      </button>
    </div>
  );
}
