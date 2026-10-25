// ДЕМО-ЗНАЧЕНИЯ для главного экрана. Взяты из макета, в API их нет.
// Когда бэк начнёт отдавать счета и имя пользователя, заменить в одном месте
// (src/lib/api.ts) и удалить этот файл.

export const DEMO_USER_NAME = "Анна";

export interface DemoAccount {
  id: string;
  title: string;
  amount: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { id: "settlement", title: "Расчётный счёт", amount: "412,6 млн ₽" },
  { id: "credit_line", title: "Кредитная линия", amount: "1,2 млрд ₽" },
  { id: "deposit", title: "Депозит", amount: "300 млн ₽" },
];
