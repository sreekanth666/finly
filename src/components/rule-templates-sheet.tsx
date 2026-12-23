import { Typography } from 'heroui-native';
import { Check, ChevronRight, CircleSlash2, Lightbulb } from '@/components/icons';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';
import { iconFor } from './icon-registry';
import { Sheet } from './sheet';

import type { CategoryRow } from '@/db/schema';
import { findCategoryByName } from '@/domain/categories';
import { RULE_TEMPLATES, type RuleTemplate } from '@/domain/rule-templates';
import { summariseConditions } from '@/features/rules/presentation';
import { toAppColor } from '@/theme';

export type RuleTemplatesSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Active categories only — what a template's category name can resolve to. */
  categories: readonly CategoryRow[];
  /** Template id → the rule already made from it. */
  added: ReadonlyMap<string, string>;
  onPick: (template: RuleTemplate) => void;
  onOpenRule: (ruleId: string) => void;
};

function TemplateCard({
  template,
  category,
  addedRuleId,
  onPress,
}: {
  template: RuleTemplate;
  category: CategoryRow | null;
  addedRuleId: string | undefined;
  onPress: () => void;
}) {
  const isAdded = addedRuleId !== undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        isAdded ? `${template.name}, already added. Open it` : `${template.name}. Open as a new rule`
      }
      onPress={onPress}
      className="gap-3 rounded-3xl bg-surface p-5 active:opacity-60">
      <View className="flex-row items-center gap-3">
        <Icon
          icon={category === null ? CircleSlash2 : iconFor(category.icon)}
          color={category === null ? 'muted' : toAppColor(category.colorToken, 'muted')}
          size={22}
        />
        <View className="flex-1 gap-0.5">
          <Typography type="body" weight="semibold" numberOfLines={2}>
            {template.name}
          </Typography>
          {/* A category renamed or archived since install can't be filled in;
              the editor says so and lets them pick. */}
          <Typography className="type-caption text-muted" numberOfLines={1}>
            {category === null ? 'Pick a category' : `Files under ${category.name}`}
          </Typography>
        </View>
        {isAdded ? (
          <View className="flex-row items-center gap-1">
            <Icon icon={Check} color="link" size={18} />
            <Typography className="type-caption text-link">
              Added
            </Typography>
          </View>
        ) : (
          <Icon icon={ChevronRight} color="muted" size={18} />
        )}
      </View>

      <Typography className="type-caption text-muted">
        {summariseConditions(template.conditions, template.matchMode)}
      </Typography>

      <View className="flex-row flex-wrap gap-2">
        <View className="rounded-full bg-surface-secondary px-2.5 py-1">
          <Typography className="type-caption text-muted">
            {`Priority ${template.priority}`}
          </Typography>
        </View>
        {template.matchMode === 'all' && (
          <View className="rounded-full bg-surface-secondary px-2.5 py-1">
            <Typography className="type-caption text-muted">
              Match all
            </Typography>
          </View>
        )}
        {template.countsToBudget === false && (
          <View className="rounded-full bg-surface-secondary px-2.5 py-1">
            <Typography className="type-caption text-muted">
              Off budget
            </Typography>
          </View>
        )}
      </View>

      <View className="flex-row items-start gap-2">
        <Icon icon={Lightbulb} color="link" size={18} />
        <Typography className="type-caption flex-1">
          {template.lesson}
        </Typography>
      </View>
    </Pressable>
  );
}

/**
 * Every template, in the order the rules would run once added.
 *
 * Picking one opens the editor already filled in, rather than adding it
 * outright: seeing the conditions, the priority and the match preview is how
 * someone learns to write the next rule themselves, and nothing is saved until
 * they say so. A template already added opens that rule instead, so it can't
 * be added twice by accident.
 */
export function RuleTemplatesSheet({
  isOpen,
  onOpenChange,
  categories,
  added,
  onPick,
  onOpenRule,
}: RuleTemplatesSheetProps) {
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Start from a template"
      subtitle="Listed in the order they’d run. Each opens in the editor, so you can see how it’s built and change anything before saving."
      size="88%">
      {RULE_TEMPLATES.map((template) => {
        const addedRuleId = added.get(template.id);

        return (
          <TemplateCard
            key={template.id}
            template={template}
            category={findCategoryByName(categories, template.categoryName)}
            addedRuleId={addedRuleId}
            onPress={() =>
              addedRuleId === undefined ? onPick(template) : onOpenRule(addedRuleId)
            }
          />
        );
      })}
    </Sheet>
  );
}
