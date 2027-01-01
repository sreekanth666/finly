import { ADD_BUTTON_CLEARANCE, ManageNewCategory } from '@/components/manage-new-category';
import { ManageScreen } from '@/components/manage-screen';
import { iconFor } from '@/components/icon-registry';
import {
  renameCategory,
  reorderCategories,
  setCategoryArchived,
} from '@/db/repositories/categories';
import type { CategoryRow } from '@/db/schema';
import { useAction } from '@/db/use-action';
import { useCategories } from '@/features/catalog/hooks';

const toItem = (category: CategoryRow) => ({
  id: category.id,
  name: category.name,
  icon: iconFor(category.icon),
});

export default function CategoriesSettingsScreen() {
  const categories = useCategories(true);

  /* Writes go through useAction so a rejected rename says why, rather than
     throwing out of a press handler with nothing to catch it. */
  const rename = useAction(renameCategory);
  const reorder = useAction(reorderCategories);
  const archive = useAction(setCategoryArchived);

  const rows = categories.data;

  return (
    <ManageScreen
      title="Categories"
      active={rows?.filter((row) => !row.isArchived).map(toItem)}
      archived={(rows ?? []).filter((row) => row.isArchived).map(toItem)}
      error={categories.error}
      onRetry={categories.refetch}
      onRename={(id, name) => void rename.run(id, name)}
      onReorder={(ids) => void reorder.run(ids)}
      onSetArchived={async (id, isArchived) => (await archive.run(id, isArchived)).ok}
      add={<ManageNewCategory />}
      focusClearance={ADD_BUTTON_CLEARANCE}
      footnote="Archived categories stay on old expenses."
      failure={rename.errorMessage ?? reorder.errorMessage ?? archive.errorMessage}
    />
  );
}
