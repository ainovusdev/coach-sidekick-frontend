'use client'

import type { ReactNode } from 'react'

import {
  PROFICIENT_RUNG,
  RUBRIC_LEGEND,
  RUNG_NAMES,
  formatProficiencyScore,
} from '@/config/proficiency-rubric'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export type RubricScale = 'trainee' | 'graduate'

const BAR_LINE = `The bar is rung ${PROFICIENT_RUNG} (${RUNG_NAMES[PROFICIENT_RUNG]}), the same on both scales.`

/**
 * The score a rung maps to on the current scale. Mirrors the curve the
 * backend applies (`ScoringService.map_rung_to_score`) and the wording of
 * `RUBRIC_LEGEND`; it is only used to tell a current score from one stored
 * under the earlier graduate curve, never to compute a score.
 */
function currentScoreFor(rung: number, scale: RubricScale): number {
  if (scale === 'trainee')
    return rung <= PROFICIENT_RUNG ? rung : Math.round(rung * 13) / 10
  return rung >= PROFICIENT_RUNG ? rung : rung - 1
}

/** Why one criterion's rung reads as the score it does. */
export function criterionScoreLines(
  rung: number,
  score: number,
  scale: RubricScale,
): string[] {
  const name = RUNG_NAMES[rung] ?? `Rung ${rung}`
  const head = `Rung ${rung} of 7 (${name}) scores ${formatProficiencyScore(score)} on the ${scale} scale.`
  if (Math.abs(currentScoreFor(rung, scale) - score) > 0.05) {
    // Scored before the scale was last revised: the legend would not add up.
    return [
      head,
      'This session was scored under an earlier version of the scale, so its score does not follow the current mapping.',
      BAR_LINE,
    ]
  }
  return [head, RUBRIC_LEGEND[scale], BAR_LINE]
}

/** The scale as a whole: for an overall score, or the scale badge. */
export function scaleLines(scales: RubricScale[]): string[] {
  return [...scales.map(s => RUBRIC_LEGEND[s]), BAR_LINE]
}

/**
 * Wraps a score (or the scale badge) so hovering or focusing it explains the
 * scale. The trigger is focusable, so the explanation is reachable by keyboard
 * (the tooltip is its description); the printed legend under the scores stays
 * for touch screens.
 */
export function ScoreScaleTooltip({
  lines,
  children,
  className,
}: {
  lines: string[]
  children: ReactNode
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          data-testid="score-scale-tooltip"
          className={cn(
            'cursor-help rounded-sm underline decoration-dotted decoration-ink-4 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ds-accent',
            className,
          )}
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[280px] space-y-1.5 py-2 text-left text-pretty">
        {lines.map((line, i) => (
          <p key={line} className={i === 0 ? 'font-medium' : undefined}>
            {line}
          </p>
        ))}
      </TooltipContent>
    </Tooltip>
  )
}
