'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Filter,
  User,
  Users,
  X,
  ChevronDown,
  Search,
  Check,
  UserCheck,
  Send,
  Clock,
  UserX,
} from 'lucide-react'
import { StatusFilter } from '../hooks/use-clients-data'

interface Coach {
  id: string
  name: string
}

interface ClientsFiltersProps {
  // Status filter
  statusFilter: StatusFilter
  onStatusFilter: (status: StatusFilter) => void

  // Coach filter
  coaches: Coach[]
  loadingCoaches: boolean
  selectedCoachId: string | null
  selectedCoach: Coach | undefined
  onCoachFilter: (coachId: string | null) => void

  // General
  hasActiveFilters: boolean
  onClearFilters: () => void
}

const STATUS_OPTIONS: {
  value: StatusFilter
  label: string
  icon: React.ReactNode
}[] = [
  { value: 'all', label: 'All Clients', icon: <Users className="h-3 w-3" /> },
  {
    value: 'active',
    label: 'Active (7 days)',
    icon: <Clock className="h-3 w-3" />,
  },
  { value: 'invited', label: 'Invited', icon: <Send className="h-3 w-3" /> },
  {
    value: 'not_invited',
    label: 'Not Invited',
    icon: <User className="h-3 w-3" />,
  },
  {
    value: 'no_recent_session',
    label: 'No session in 30+ days',
    icon: <UserX className="h-3 w-3" />,
  },
]

export default function ClientsFilters({
  statusFilter,
  onStatusFilter,
  coaches,
  loadingCoaches,
  selectedCoachId,
  selectedCoach,
  onCoachFilter,
  hasActiveFilters,
  onClearFilters,
}: ClientsFiltersProps) {
  const [coachSearch, setCoachSearch] = useState('')
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false)
  const [coachPopoverOpen, setCoachPopoverOpen] = useState(false)

  // Filter coaches based on search
  const filteredCoaches = coaches.filter(coach =>
    coach.name.toLowerCase().includes(coachSearch.toLowerCase()),
  )

  // Get current status label
  const currentStatusLabel =
    STATUS_OPTIONS.find(opt => opt.value === statusFilter)?.label ||
    'All Clients'

  return (
    <div className="mb-6 space-y-4">
      {/* Filters Row - Side by Side */}
      <div className="flex items-center gap-6 flex-wrap">
        {/* Status Filter */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-ink-3 " />
            <span className="text-sm font-medium text-ink-2 ">Status:</span>
          </div>

          <Popover open={statusPopoverOpen} onOpenChange={setStatusPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="min-w-[160px] justify-between text-xs"
                data-testid="clients-status-filter"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="h-3 w-3" />
                  {currentStatusLabel}
                </div>
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[220px] p-0" align="start">
              <div className="p-1">
                {STATUS_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    onClick={() => {
                      onStatusFilter(option.value)
                      setStatusPopoverOpen(false)
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-2 text-xs rounded-md hover:bg-surface-3 ${
                      statusFilter === option.value
                        ? 'bg-surface-3 font-medium'
                        : ''
                    }`}
                  >
                    {option.icon}
                    <span className="flex-1 text-left">{option.label}</span>
                    {statusFilter === option.value && (
                      <Check className="h-3 w-3 text-ink-3 " />
                    )}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Coach Filter */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-ink-3 " />
            <span className="text-sm font-medium text-ink-2 ">Coach:</span>
          </div>

          <Popover open={coachPopoverOpen} onOpenChange={setCoachPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="min-w-[200px] justify-between text-xs"
                disabled={loadingCoaches}
              >
                <div className="flex items-center gap-2">
                  <Users className="h-3 w-3" />
                  {selectedCoach ? selectedCoach.name : 'All Coaches'}
                </div>
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[280px] p-0" align="start">
              <div className="p-2 border-b ">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-ink-4 " />
                  <Input
                    placeholder="Search coaches..."
                    value={coachSearch}
                    onChange={e => setCoachSearch(e.target.value)}
                    className="pl-7 h-8 text-xs"
                  />
                </div>
              </div>
              <ScrollArea className="h-[200px]">
                <div className="p-1">
                  {/* All Coaches Option */}
                  <button
                    onClick={() => {
                      onCoachFilter(null)
                      setCoachPopoverOpen(false)
                      setCoachSearch('')
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-2 text-xs rounded-md hover:bg-surface-3 ${
                      selectedCoachId === null ? 'bg-surface-3 font-medium' : ''
                    }`}
                  >
                    <Users className="h-3 w-3" />
                    <span className="flex-1 text-left">All Coaches</span>
                    {selectedCoachId === null && (
                      <Check className="h-3 w-3 text-ink-3 " />
                    )}
                  </button>

                  {/* Coach List */}
                  {filteredCoaches.map(coach => (
                    <button
                      key={coach.id}
                      onClick={() => {
                        onCoachFilter(coach.id)
                        setCoachPopoverOpen(false)
                        setCoachSearch('')
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-2 text-xs rounded-md hover:bg-surface-3 ${
                        selectedCoachId === coach.id
                          ? 'bg-surface-3 font-medium'
                          : ''
                      }`}
                    >
                      <User className="h-3 w-3" />
                      <span className="flex-1 text-left">{coach.name}</span>
                      {selectedCoachId === coach.id && (
                        <Check className="h-3 w-3 text-ink-3 " />
                      )}
                    </button>
                  ))}

                  {filteredCoaches.length === 0 && (
                    <div className="px-2 py-4 text-xs text-ink-3 text-center">
                      No coaches found
                    </div>
                  )}
                </div>
              </ScrollArea>
              {coaches.length > 0 && (
                <div className="p-2 border-t text-xs text-ink-3 text-center">
                  {coaches.length} coaches total
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>

        {/* Clear All Filters */}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="text-ink-3 hover:text-ink-2 text-xs"
          >
            <X className="h-3 w-3 mr-1" />
            Clear filters
          </Button>
        )}
      </div>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <div className="p-3 bg-ds-accent-bg border border-ds-accent rounded-lg space-y-2">
          {statusFilter !== 'all' && (
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-ds-accent " />
              <span className="text-sm font-medium text-ds-accent ">
                Status: {currentStatusLabel}
              </span>
            </div>
          )}
          {selectedCoach && (
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-ds-accent " />
              <span className="text-sm font-medium text-ds-accent ">
                Coach: {selectedCoach.name}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
