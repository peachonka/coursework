
import React, { useCallback, useEffect, useState } from 'react';
import { DateRange, Income } from '../../types';
import { budgetApi } from '../../api';
import {
  BanknoteIcon,
  PlusIcon,
  FilterIcon,
  Trash2Icon,
  PencilIcon
} from 'lucide-react';
import { formatDateToString } from '../../utils/dateUtils';
import IncomeForm from './IncomeForm';
import FilterForm from '../shared/FilterForm';

const IncomeList: React.FC = () => {
  const [isAddingIncome, setIsAddingIncome] = useState(false);
  const [isEditingIncome, setIsEditingIncome] = useState(false);
  const [showFilter, setShowFilter] = useState(false);

  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [selectedIncomeId, setSelectedIncomeId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchIncomes = useCallback(async () => {
    try {
      const params = {
        startDate: dateRange?.startDate?.toISOString(),
        endDate: dateRange?.endDate?.toISOString()
      };

      const data = await budgetApi.incomes.getAll(params);
      setIncomes(data);

      setSelectedIncomeId((currentId) =>
        currentId && data.some((income: Income) => income.id === currentId)
          ? currentId
          : null
      );
    } catch (error) {
      console.error('Failed to fetch incomes:', error);
    }
  }, [dateRange]);

  useEffect(() => {
    fetchIncomes();
  }, [fetchIncomes]);

  const selectedIncome = incomes.find(
    (income) => income.id === selectedIncomeId
  );

  const handleFilterApply = (range: DateRange | undefined) => {
    setDateRange(range);
    setShowFilter(false);
    setSelectedIncomeId(null);
  };

  const handleDeleteIncome = async () => {
    if (!selectedIncome) return;

    const confirmed = window.confirm(
      `Удалить доход на сумму ${selectedIncome.amount.toLocaleString()} ₽?`
    );

    if (!confirmed) return;

    try {
      setIsDeleting(true);

      await budgetApi.incomes.delete(selectedIncome.id);

      setIncomes((current) =>
        current.filter((income) => income.id !== selectedIncome.id)
      );

      setSelectedIncomeId(null);
    } catch (error) {
      console.error('Failed to delete income:', error);
      alert('Не удалось удалить доход. Попробуйте ещё раз.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditIncome = () => {
    if (!selectedIncome) return;
    setIsEditingIncome(true);
  };

  const handleFormSaved = async () => {
    setIsAddingIncome(false);
    setIsEditingIncome(false);
    setSelectedIncomeId(null);
    await fetchIncomes();
  };

  const totalIncome = incomes.reduce(
    (sum, income) => sum + income.amount,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex md:items-center space-y-2 md:space-y-0 md:flex-row flex-col justify-between">
        <div className="flex items-center">
          <BanknoteIcon size={24} className="text-green-500 mr-2" />
          <h1 className="text-2xl font-bold text-gray-800">Доходы</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowFilter(!showFilter)}
            className={`flex items-center px-3 py-2 rounded-md transition-colors ${
              showFilter
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            <FilterIcon size={16} className="mr-1" />
            Фильтр
          </button>

          <button
            onClick={() => {
              setSelectedIncomeId(null);
              setIsAddingIncome(true);
              setIsEditingIncome(false);
            }}
            className="flex items-center px-3 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 transition-colors"
          >
            <PlusIcon size={16} className="mr-1" />
            Добавить доход
          </button>

          <button
            onClick={handleDeleteIncome}
            disabled={!selectedIncome || isDeleting}
            title="Удалить выбранный доход"
            className="flex items-center justify-center p-2 rounded-md bg-red-500 text-white hover:bg-red-600 transition-colors disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            <Trash2Icon size={20} />
          </button>

          <button
            onClick={handleEditIncome}
            disabled={!selectedIncome}
            title="Редактировать выбранный доход"
            className="flex items-center justify-center p-2 rounded-md bg-blue-500 text-white hover:bg-blue-600 transition-colors disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            <PencilIcon size={20} />
          </button>
        </div>
      </div>

      {showFilter && (
        <FilterForm
          onApply={handleFilterApply}
          onCancel={() => setShowFilter(false)}
          initialDateRange={dateRange}
        />
      )}

      {isAddingIncome && (
        <IncomeForm
          onClose={() => setIsAddingIncome(false)}
          onSaved={handleFormSaved}
        />
      )}

      {isEditingIncome && selectedIncome && (
        <IncomeForm
          income={selectedIncome}
          onClose={() => setIsEditingIncome(false)}
          onSaved={handleFormSaved}
        />
      )}

      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-800">
              Список доходов
            </h2>

            <div className="text-green-600 font-semibold">
              Итого: {totalIncome.toLocaleString()} ₽
            </div>
          </div>
        </div>

        {incomes.length === 0 ? (
          <div className="text-center py-8">
            <BanknoteIcon
              size={40}
              className="mx-auto text-gray-300 mb-3"
            />

            <p className="text-gray-500">Записи о доходах отсутствуют</p>

            <button
              onClick={() => setIsAddingIncome(true)}
              className="mt-4 px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 transition-colors"
            >
              Добавить первый доход
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Дата
                  </th>

                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Тип
                  </th>

                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Сумма
                  </th>

                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Член семьи
                  </th>
                </tr>
              </thead>

              <tbody className="bg-white divide-y divide-gray-200">
                {incomes.map((income) => {
                  const isSelected = selectedIncomeId === income.id;

                  return (
                    <tr
                      key={income.id}
                      onClick={() =>
                        setSelectedIncomeId(
                          isSelected ? null : income.id
                        )
                      }
                      aria-selected={isSelected}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-green-100 hover:bg-green-100'
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatDateToString(new Date(income.date))}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800 capitalize">
                          {income.type}
                        </span>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-green-600">
                        +{income.amount.toLocaleString()} ₽
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {income.familyMember?.name ?? 'Не указан'}
                        {income.familyMember?.relationshipType
                          ? ` (${income.familyMember.relationshipType})`
                          : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default IncomeList;
