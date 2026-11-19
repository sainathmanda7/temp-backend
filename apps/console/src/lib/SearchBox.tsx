import { useEffect, useState } from "react";
import { SearchInput } from "@myntup/ui";
import { useDebounced } from "./useDebounced";

/** Search field that types instantly but only updates the URL (and the query) after a pause. */
export function SearchBox({
  value,
  onChange,
  label,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const debounced = useDebounced(text);

  useEffect(() => {
    if (debounced !== value) onChange(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  // Back/forward navigation changes the URL; follow it.
  useEffect(() => setText(value), [value]);

  return (
    <SearchInput
      label={label}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      className={className}
    />
  );
}
