import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { _postApi } from "@/redux/actions/api";
import { UPDATE_BUSINESS_SETTINGS } from "@/redux/actions/actionTypes";

export default function useSaveAgingPeriods(kind = "receivable") {
  const dispatch = useDispatch();
  const { activeBusiness, user } = useSelector((state) => state.auth);
  const [saving, setSaving] = useState(false);

  const save = (periods) => {
    if (!activeBusiness?.id) return;
    setSaving(true);
    _postApi(
      `/account/update-aging-periods/${activeBusiness.id}`,
      {
        aging_periods: periods,
        kind,
        user_id: user?.id || user?.user_id,
      },
      (resp) => {
        setSaving(false);
        if (resp?.success) {
          dispatch({
            type: UPDATE_BUSINESS_SETTINGS,
            payload: {
              business:
                resp.business ||
                resp.results || {
                  id: activeBusiness.id,
                },
            },
          });
          toast.success(
            kind === "payable"
              ? "Payable aging periods saved"
              : "Receivable aging periods saved",
          );
        } else {
          toast.error(resp?.message || "Failed to save aging periods");
        }
      },
      (err) => {
        setSaving(false);
        toast.error(err?.message || "Failed to save aging periods");
      },
    );
  };

  return { saving, save };
}
