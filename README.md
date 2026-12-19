# fivem-roleplay-core

Учебный проект: серверная часть GTA V RP на FiveM (Enhanced) на JavaScript.
Цель: шаг за шагом собрать ядро RP-режима, чтобы разобраться в клиент-серверной
архитектуре FiveM, работе с MariaDB и безопасной обработке данных игроков.

## Статус

Ранняя стадия, сделано только базовое.

| Система | Статус |
|---|---|
| Команда `/invis` (невидимость) | готово |
| Регистрация персонажа (`/register`, `/char`), MariaDB | готово |
| Вход (авторизация) | не требуется: персонаж привязан к аккаунту |
| Банк и переводы | готово |
| Инвентарь | в планах |

## Стек

- FiveM for GTAV Enhanced (early access), txAdmin
- JavaScript (клиентские и серверные скрипты)
- MariaDB (oxmysql)

## Как запустить

1. Поднять локальный сервер FiveM по официальной инструкции (docs.fivem.net).
2. Установить MariaDB и создать базу и пользователя:

   ```sql
   CREATE DATABASE fivem_rp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'fivem'@'localhost' IDENTIFIED BY 'ваш_пароль';
   GRANT ALL PRIVILEGES ON fivem_rp.* TO 'fivem'@'localhost';
   ```

3. Выполнить SQL-файлы из папки `sql/` в базе `fivem_rp`: сначала `characters.sql`, затем `bank_log.sql` (порядок важен, `bank_log` ссылается на `characters`).
4. Скачать ресурс `oxmysql` (раздел Releases репозитория overextended/oxmysql) и положить в `resources/` сервера.
5. Скопировать папку проекта в `resources/` сервера.
6. Добавить в `server.cfg` (строка с `set` должна стоять выше всех `ensure`):

   ```
   set mysql_connection_string "mysql://fivem:ваш_пароль@127.0.0.1:3306/fivem_rp?charset=utf8mb4"
   ensure oxmysql
   ensure fivem-roleplay-core
   ```

7. Зайти на сервер и проверить команды из раздела ниже.

## Команды

| Команда | Что делает |
|---|---|
| `/register Имя Фамилия` | создаёт персонажа |
| `/char` | показывает ID, имя и баланс |
| `/pay ID сумма` | переводит деньги другому персонажу |
| `/invis` | включает и выключает невидимость |

## О разработке

Задачи я ставлю сам, проверяю результат
в игре и разбираюсь в каждом решении.