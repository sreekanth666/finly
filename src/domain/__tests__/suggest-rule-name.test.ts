import { suggestRuleName, type RuleCondition } from '@/domain/rules';

const when = (value: string): RuleCondition => ({ field: 'item', operator: 'contains', value });

describe('suggestRuleName', () => {
  it('names what is matched and what is filled', () => {
    expect(
      suggestRuleName([when('swiggy')], [{ type: 'set_category', categoryId: 'c' }], {
        categoryName: 'Food',
      }),
    ).toBe('Swiggy to Food');
  });

  it('falls back to the account, then the budget, then the value alone', () => {
    expect(
      suggestRuleName([when('rent')], [{ type: 'set_account', accountId: 'a' }], {
        accountName: 'HDFC',
      }),
    ).toBe('Rent to HDFC');
    expect(
      suggestRuleName([when('laptop')], [{ type: 'set_counts_to_budget', countsToBudget: false }]),
    ).toBe('Laptop to outside budget');
    expect(suggestRuleName([when('x')], [])).toBe('X');
    expect(suggestRuleName([when(' ')], [])).toBe('New rule');
  });
});
