import { useEffect, useRef, useState } from "react";
import { CheckOutlined, DownOutlined } from "@ant-design/icons";
import { MdCheckCircleOutline, MdErrorOutline } from "react-icons/md";
import "./StatusSelectField.css";

const STATUS_OPTIONS = [
  {
    value: 1,
    label: "Active",
    pill: "Active",
    tone: "active",
    Icon: MdCheckCircleOutline,
  },
  {
    value: 0,
    label: "Inactive",
    pill: "Inactive",
    tone: "inactive",
    Icon: MdErrorOutline,
  },
];

/**
 * Rich Active/Inactive dropdown selector compatible with Ant Design Form.Item.
 */
function StatusSelectField({
  id,
  value,
  onChange,
  placeholder = "Select status",
  disabled = false,
  kicker = "SELECT STATUS",
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const hasValue = value !== undefined && value !== null && value !== "";
  const normalizedValue = hasValue ? Number(value) : null;
  const selected =
    STATUS_OPTIONS.find((option) => option.value === normalizedValue) || null;
  const SelectedIcon = selected?.Icon || null;

  return (
    <div className="status-select-wrap" ref={wrapRef}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        className={`status-select-trigger ${open ? "is-open" : ""} ${
          !selected ? "is-placeholder" : ""
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
      >
        <span className="status-select-trigger-main">
          {selected && SelectedIcon ? (
            <span className={`status-select-ico is-trigger tone-${selected.tone}`}>
              <SelectedIcon aria-hidden="true" />
            </span>
          ) : null}
          <span className="status-select-trigger-label">
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <DownOutlined
          className={`status-select-arrow ${open ? "is-open" : ""}`}
        />
      </button>

      {open && (
        <div
          className="status-select-dropdown"
          role="dialog"
          aria-label="Select status"
        >
          <div className="status-select-kicker">{kicker}</div>
          <div className="status-select-list" role="listbox">
            {STATUS_OPTIONS.map((option) => {
              const Icon = option.Icon;
              const isActive = normalizedValue === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  className={`status-select-option ${isActive ? "is-active" : ""}`}
                  onClick={() => {
                    onChange?.(option.value);
                    setOpen(false);
                  }}
                >
                  <span className={`status-select-ico tone-${option.tone}`}>
                    <Icon aria-hidden="true" />
                  </span>
                  <span className="status-select-name">{option.label}</span>
                  <span className={`status-select-pill tone-${option.tone}`}>
                    {option.pill}
                  </span>
                  <span className="status-select-check" aria-hidden="true">
                    {isActive && <CheckOutlined />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default StatusSelectField;
