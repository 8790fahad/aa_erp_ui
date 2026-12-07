import { useState } from "react";
import { Settings2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import AgingPeriodsSettings from "./AgingPeriodsSettings";
import { previewAgingLabels } from "@/utils/agingPeriods";

export default function AgingSettingsButton({
  periods,
  saving = false,
  onSave,
  title = "Aging periods",
  description,
  labeled = false,
}) {
  const [open, setOpen] = useState(false);
  const preview = previewAgingLabels(periods);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {labeled ? (
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-700 hover:bg-gray-50"
            title={title}
          >
            <Settings2 className="h-3.5 w-3.5 text-gray-500" />
            <span className="font-medium">Aging periods</span>
            <span className="hidden max-w-[14rem] truncate text-xs text-gray-500 sm:inline">
              {preview}
            </span>
          </button>
        ) : (
          <button
            type="button"
            className="rounded-md border border-gray-300 p-1 text-gray-500 hover:bg-white hover:text-gray-800"
            title={title || "Set aging periods"}
            aria-label={title || "Set aging periods"}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-4">
        <AgingPeriodsSettings
          initialPeriods={periods}
          saving={saving}
          onSave={(next) => {
            onSave?.(next);
            setOpen(false);
          }}
          title={title}
          description={description}
          compact
        />
      </PopoverContent>
    </Popover>
  );
}
