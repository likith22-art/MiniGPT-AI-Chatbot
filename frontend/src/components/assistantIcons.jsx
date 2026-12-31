import React from 'react';
import {
  Sparkles,
  Code2,
  GraduationCap,
  Feather,
  Briefcase,
  Bot,
  Lightbulb,
  BookOpen,
  Cpu,
  PenTool,
} from 'lucide-react';

export const ICON_MAP = {
  Sparkles,
  Code2,
  GraduationCap,
  Feather,
  Briefcase,
  Bot,
  Lightbulb,
  BookOpen,
  Cpu,
  PenTool,
};

export const ICON_OPTIONS = Object.keys(ICON_MAP);

export function AssistantIcon({ name = 'Sparkles', className = 'w-4 h-4' }) {
  const Icon = ICON_MAP[name] || Sparkles;
  return <Icon className={className} />;
}
