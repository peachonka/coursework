
import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Expense, DateRange, FamilyMember } from '../../types';
import {
  ShoppingCartIcon,
  PlusIcon,
  FilterIcon,
  CalendarClockIcon,
  Loader2Icon,
  Trash2Icon,
  PencilIcon
} from 'lucide-react';
import { formatDateToString } from '../../utils/dateUtils';
import ExpenseForm from './ExpenseForm';
import FilterForm from '../shared/FilterForm';
import { budgetApi, familyApi } from '../../api';

interface ExpenseOutletContext {
  refreshFamilyBalance: () => Promise<void>;
}

const ExpenseList: React.FC = () => {
  const { refreshFamilyBalance } =
    useOutletContext<ExpenseOutletContext>();

  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [isAddingPlannedExpense, setIsAddingPlannedExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);

  const [showFilter, setShowFilter] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [showPlannedOnly, setShowPlannedOnly] = useState(false);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hoveredExpenseId, setHoveredExpenseId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const currentMember = await familyApi.getCurrentMember();

      const expensesData = await budgetApi.expenses.getAll({
        startDate: dateRange?.startDate?.toISOString(),
        endDate: dateRange?.endDate?.toISOString(),
        isPlanned: showPlannedOnly ? true : undefined
      });

      const members = await familyApi.getMembers(
        currentMember.data.member.familyId
      );

      setFamilyMembers(members);
      setExpenses(expensesData);
    } catch (error) {
      console.error('Failed to load expenses:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setIsLoading(true);
    loadData();
  }, [dateRange, showPlannedOnly]);

  const handleToggleFilter = () => {
    setShowFilter(prev => !prev);
  };

  const handleTogglePlannedOnly = () => {
    setSelectedExpenseId(null);
    setShowPlannedOnly(prev => !prev);
  };

  const handleFilterApply = (range: DateRange | undefined) => {
    setDateRange(range);
    setShowFilter(false);
    setSelectedExpenseId(null);
  };

  const closeExpenseForm = () => {
    setIsAddingExpense(false);
    setIsAddingPlannedExpense(false);
    setEditingExpense(null);
  };

  const handleExpenseSaved = async () => {
    closeExpenseForm();
    setSelectedExpenseId(null);

    await loadData();
    await refreshFamilyBalance();
  };

  const handleDeleteExpense = async () => {
    if (!selectedExpenseId || isProcessing) return;

    const confirmed = window.confirm(
      'Вы действительно хотите удалить выбранный расход?'
    );

    if (!confirmed) return;

    const expenseId = selectedExpenseId;
    setIsProcessing(expenseId);

    try {
      await budgetApi.expenses.delete(expenseId);

      setExpenses(prev =>
        prev.filter(expense => expense.id !== expenseId)
      );

      setSelectedExpenseId(null);

      await refreshFamilyBalance();
    } catch (error) {
      console.error('Failed to delete expense:', error);
      alert('Не удалось удалить расход. Попробуйте ещё раз.');
    } finally {
      setIsProcessing(null);
    }
  };

  const handleCompletePlannedExpense = async (expenseId: string) => {
    if (isProcessing) return;

    setIsProcessing(expenseId);

    try {
      await budgetApi.expenses.complete(expenseId);

      await loadData();
      await refreshFamilyBalance();
    } catch (error) {
      console.error('Failed to complete planned expense:', error);
      alert('Не удалось выполнить запланированный расход.');
    } finally {
      setIsProcessing(null);
    }
  };

  const getFamilyMemberName = (id: string) => {
    const member = familyMembers.find(m => m.id === id);

    return member
      ? `${member.name} (${member.relationshipType})`
      : 'Неизвестный участник';
  };

  const handleExpenseAdded = (newExpense: Expense) => {
    setExpenses(prev => [...prev, newExpense]);
  };

  const filteredExpenses = showPlannedOnly
    ? expenses.filter(expense => expense.isPlanned)
    : expenses;

  const totalExpenses = filteredExpenses.reduce(
    (sum, expense) => sum + expense.amount,
    0
  );

  const selectedExpense = expenses.find(
    expense => expense.id === selectedExpenseId
  );

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2Icon className="animate-spin text-blue-500" size={32} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start space-y-2 flex-col justify-between">
        <div className="flex items-center">
          <ShoppingCartIcon size={24} className="text-red-500 mr-2" />
          <h1 className="text-2xl font-bold text-gray-800 mr-10">
            Расходы
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:justify-between w-full">
          <div className="flex space-x-2 flex-row h-10">
            <button
              onClick={handleTogglePlannedOnly}
              className={`flex items-center px-3 py-2 ${
                showPlannedOnly
                  ? 'bg-amber-500 text-white'
                  : 'bg-gray-200 text-gray-700'
              } rounded-md hover:bg-opacity-90 transition-colors`}
            >
              <CalendarClockIcon size={16} className="mr-1" />
              {showPlannedOnly ? 'Только запланированные' : 'Все расходы'}
            </button>

            <button
              onClick={handleToggleFilter}
              className={`flex items-center px-3 py-2 ${
                showFilter
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700'
              } rounded-md hover:bg-opacity-90 transition-colors`}
            >
              <FilterIcon size={16} className="mr-1" />
              Фильтр
            </button>
          </div>

          <div className="flex lg:space-x-2 lg:space-y-0 space-y-2 lg:flex-row flex-col">
            <button
              onClick={() => {
                setEditingExpense(null);
                setIsAddingPlannedExpense(true);
                setIsAddingExpense(false);
              }}
              className="flex items-center px-3 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600 transition-colors h-10"
            >
              <PlusIcon size={16} className="mr-1" />
              Запланировать
            </button>

            <button
              onClick={() => {
                setEditingExpense(null);
                setIsAddingExpense(true);
                setIsAddingPlannedExpense(false);
              }}
              className="flex items-center px-3 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors h-10"
            >
              <PlusIcon size={16} className="mr-1" />
              Добавить расход
            </button>

            {/* Сначала редактирование */}
            <button
              onClick={() => {
                if (selectedExpense) {
                  setEditingExpense(selectedExpense);
                  setIsAddingExpense(false);
                  setIsAddingPlannedExpense(false);
                }
              }}
              disabled={!selectedExpenseId || !!isProcessing}
              title="Редактировать выбранный расход"
              className="flex items-center justify-center p-2 h-10 w-10 rounded-md bg-gray-200 text-gray-700 hover:bg-blue-100 hover:text-blue-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <PencilIcon size={18} />
            </button>

            {/* Затем удаление */}
            <button
              onClick={handleDeleteExpense}
              disabled={!selectedExpenseId || !!isProcessing}
              title="Удалить выбранный расход"
              className="flex items-center justify-center p-2 h-10 w-10 rounded-md bg-gray-200 text-gray-700 hover:bg-red-100 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {isProcessing !== null &&
              isProcessing === selectedExpenseId ? (
                <Loader2Icon size={18} className="animate-spin" />
              ) : (
                <Trash2Icon size={18} />
              )}
            </button>
          </div>
        </div>
      </div>

      {showFilter && (
        <FilterForm
          onApply={handleFilterApply}
          onCancel={() => setShowFilter(false)}
          initialDateRange={dateRange}
        />
      )}

      {(isAddingExpense || isAddingPlannedExpense || editingExpense) && (
        <ExpenseForm
          onClose={closeExpenseForm}
          isPlanned={
            editingExpense
              ? editingExpense.isPlanned
              : isAddingPlannedExpense
          }
          expense={editingExpense || undefined}
          onExpenseAdded={handleExpenseAdded}
          onExpenseSaved={handleExpenseSaved}
        />
      )}

      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-800">
              {showPlannedOnly
                ? 'Запланированные расходы'
                : 'Список расходов'}
            </h2>

            <div className="text-red-600 font-semibold">
              Итого: {totalExpenses.toLocaleString()} ₽
            </div>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="text-center py-8">
            <ShoppingCartIcon
              size={40}
              className="mx-auto text-gray-300 mb-3"
            />

            <p className="text-gray-500">
              {showPlannedOnly
                ? 'Запланированные расходы не найдены.'
                : 'Записи о расходах отсутствуют.'}
            </p>

            <button
              onClick={() =>
                showPlannedOnly
                  ? setIsAddingPlannedExpense(true)
                  : setIsAddingExpense(true)
              }
              className={`mt-4 px-4 py-2 ${
                showPlannedOnly
                  ? 'bg-amber-500 hover:bg-amber-600'
                  : 'bg-red-500 hover:bg-red-600'
              } text-white rounded-md transition-colors`}
            >
              {showPlannedOnly
                ? 'Добавить запланированный'
                : 'Добавить первый расход'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Дата
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Категория
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Описание
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Сумма
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Член семьи
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Статус
                  </th>
                </tr>
              </thead>

              <tbody className="bg-white divide-y divide-gray-200">
                {filteredExpenses.map(expense => (
                  <tr
                    key={expense.id}
                    onClick={() => setSelectedExpenseId(expense.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedExpenseId === expense.id
                        ? 'bg-red-50'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateToString(expense.date)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800 capitalize">
                        {expense.category}
                      </span>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {expense.description}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-red-600">
                      -{expense.amount.toLocaleString()} ₽
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {getFamilyMemberName(expense.familyMemberId)}
                    </td>

                    <td
                      className="px-6 py-4 whitespace-nowrap"
                      onMouseEnter={() =>
                        expense.isPlanned &&
                        setHoveredExpenseId(expense.id)
                      }
                      onMouseLeave={() => setHoveredExpenseId(null)}
                    >
                      {expense.isPlanned ? (
                        hoveredExpenseId === expense.id ? (
                          <button
                            onClick={event => {
                              event.stopPropagation();
                              handleCompletePlannedExpense(expense.id);
                            }}
                            disabled={isProcessing === expense.id}
                            className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800 hover:bg-red-200 transition-colors items-center"
                          >
                            {isProcessing === expense.id && (
                              <Loader2Icon
                                className="animate-spin mr-1"
                                size={12}
                              />
                            )}
                            Выполнить
                          </button>
                        ) : (
                          <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-amber-100 text-amber-800">
                            В планах
                          </span>
                        )
                      ) : (
                        <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                          Выполнено
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExpenseList;
