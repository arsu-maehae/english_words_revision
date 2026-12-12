import { useId } from 'react'

interface ChoiceGroupProps<T extends string> {
  legend: string
  value: T
  options: readonly { value: T; label: string; lang?: 'en' | 'th' }[]
  onChange: (value: T) => void
}

/** One choice of a few, as radio buttons drawn as segments. */
export default function ChoiceGroup<T extends string>({
  legend,
  value,
  options,
  onChange,
}: ChoiceGroupProps<T>) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm whitespace-nowrap has-checked:border-indigo-600 has-checked:bg-indigo-50 has-checked:font-semibold dark:border-slate-700 dark:has-checked:border-indigo-400 dark:has-checked:bg-indigo-950"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => {
                onChange(option.value)
              }}
              className="accent-indigo-600"
            />
            <span lang={option.lang}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
