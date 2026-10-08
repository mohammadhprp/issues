"use client";

import { Download, Loader2 } from "lucide-react";
import * as React from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { downloadCsv, type CsvExportRequest } from "@/features/reports/api";

export interface CsvExportButtonProps {
  request: CsvExportRequest;
  label?: string;
  size?: ButtonProps["size"];
  variant?: ButtonProps["variant"];
  disabled?: boolean;
  className?: string;
}

/**
 * Downloads the current report table as CSV via the shared API client, so the
 * session cookie is included and the active filters are respected (spec §12).
 * The response is a `text/csv` body streamed to a blob.
 */
function CsvExportButton({
  request,
  label = "Export CSV",
  size = "sm",
  variant = "outline",
  disabled = false,
  className,
}: CsvExportButtonProps) {
  const [isExporting, setIsExporting] = React.useState(false);

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await downloadCsv(request);
      toast.success("Report exported", { description: request.filename });
    } catch (error) {
      toast.error("Export failed", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={handleExport}
      disabled={disabled || isExporting}
      aria-label={`${label} for the current filters`}
    >
      {isExporting ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <Download aria-hidden />
      )}
      {isExporting ? "Exporting…" : label}
    </Button>
  );
}

export { CsvExportButton };
