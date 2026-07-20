interface NumericKeypadProps {
  onDigit: (digit: string) => void
  onBackspace: () => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'backspace'] as const

export default function NumericKeypad({ onDigit, onBackspace }: NumericKeypadProps) {
  return (
    <div
      className="grid grid-cols-3 gap-2 p-3 bg-slate-800/95 border-t border-slate-700/80 backdrop-blur-sm"
      dir="ltr"
      lang="en-US"
      onMouseDown={(e) => e.preventDefault()}
    >
      {KEYS.map((key, index) => {
        if (key === '') {
          return <div key={index} />
        }

        const isBackspace = key === 'backspace'

        return (
          <button
            key={key}
            type="button"
            aria-label={isBackspace ? 'Backspace' : key}
            className="h-12 rounded-xl bg-slate-700/80 text-slate-100 text-xl font-semibold active:bg-slate-600 transition-colors select-none"
            onClick={() => (isBackspace ? onBackspace() : onDigit(key))}
          >
            {isBackspace ? '⌫' : key}
          </button>
        )
      })}
    </div>
  )
}
