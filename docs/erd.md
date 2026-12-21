# ERD

```mermaid
erDiagram
    suppliers {
        uuid id PK
        varchar name UK "unique sau khi chuẩn hóa"
        boolean is_active "default true"
        timestamptz created_at
        timestamptz updated_at
    }

    customers {
        uuid id PK
        uuid default_supplier_id FK "nullable - xưởng mặc định"
        varchar name UK
        boolean is_active "default true"
        timestamptz created_at
        timestamptz updated_at
    }

    seafood {
        uuid id PK
        varchar name UK
        enum category "CRAB | SHRIMP | OTHER"
        boolean is_active "default true"
        timestamptz created_at
        timestamptz updated_at
    }

    daily_prices {
        uuid id PK
        uuid seafood_id FK "UK cùng customer_id + price_date, NULLS NOT DISTINCT"
        uuid customer_id FK "nullable - null là giá chung"
        date price_date
        bigint unit_price "VND/kg, lớn hơn hoặc bằng 0"
        timestamptz created_at
        timestamptz updated_at
    }

    sales {
        uuid id PK
        bigint sale_no UK "identity - hiển thị PK0044"
        uuid customer_id FK
        date sale_date
        text note "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    sale_items {
        uuid id PK
        uuid sale_id FK "xóa phiếu thì xóa dòng"
        smallint position "UK cùng sale_id - thứ tự dòng"
        uuid supplier_id FK "điền sẵn từ xưởng mặc định của khách, sửa được"
        uuid seafood_id FK
        decimal sold_quantity "12,3 - lớn hơn 0"
        decimal dead_quantity "12,3 - default 0, nhỏ hơn hoặc bằng sold"
        bigint unit_price "VND, lớn hơn hoặc bằng 0"
        timestamptz created_at
        timestamptz updated_at
    }

    statements {
        uuid id PK
        bigint statement_no UK "identity - hiển thị BK0001"
        enum type "CUSTOMER | SUPPLIER"
        uuid customer_id FK "nullable - CHECK theo type"
        uuid supplier_id FK "nullable - CHECK theo type"
        varchar party_name "snapshot tên lúc chốt"
        date start_date "kỳ không chồng nhau cùng đối tác, trừ CANCELLED"
        date end_date "lớn hơn hoặc bằng start_date"
        bigint total_amount
        enum status "CLOSED | SETTLED | CANCELLED"
        timestamptz closed_at
        timestamptz settled_at "có khi và chỉ khi SETTLED"
        timestamptz created_at
        timestamptz updated_at
    }

    statement_items {
        uuid id PK
        uuid statement_id FK "FK kép cùng statement_type"
        enum statement_type "CUSTOMER | SUPPLIER"
        uuid sale_item_id FK "nullable khi đã released - partial UK cùng statement_type khi chưa released"
        date transaction_date "snapshot"
        varchar seafood_name "snapshot"
        decimal quantity "snapshot - SL bán, hoặc SL chết với bảng kê xưởng"
        decimal dead_quantity "snapshot, = 0 với bảng kê xưởng"
        bigint unit_price "snapshot - giá cua chết nhập tay với bảng kê xưởng"
        bigint amount "snapshot"
        timestamptz released_at "nullable - set khi hủy chốt"
    }

    users {
        uuid id PK
        text username UK "chữ thường, 3-64 ký tự"
        text password_hash "scrypt"
        timestamptz created_at
        timestamptz updated_at
    }

    sessions {
        text token_hash PK "SHA-256, không lưu token gốc"
        uuid user_id FK
        timestamptz expires_at "7 ngày sau khi đăng nhập"
        timestamptz created_at
    }

    users ||--o{ sessions : "phiên đăng nhập"
    suppliers |o--o{ customers : "xưởng mặc định"
    seafood ||--o{ daily_prices : "giá theo ngày"
    customers |o--o{ daily_prices : "giá riêng"
    customers ||--o{ sales : "có phiếu bán"
    sales ||--|{ sale_items : "gồm các dòng"
    suppliers ||--o{ sale_items : "cung cấp"
    seafood ||--o{ sale_items : "loại hải sản"

    customers |o--o{ statements : "bảng kê khách"
    suppliers |o--o{ statements : "bảng kê xưởng"
    statements ||--|{ statement_items : "chi tiết snapshot"
    sale_items |o--o{ statement_items : "nguồn giao dịch bán"
```

## Rules the diagram cannot show
- Dead crab has no table of its own: it is `sale_items.dead_quantity`. The dead price is stored only in `statement_items` when a supplier statement is closed (spec 007).
- One sale line may be in one active CUSTOMER statement and one active SUPPLIER statement at the same time, so the partial unique index is `(sale_item_id, statement_type) WHERE released_at IS NULL`.
- Periods of one party may not overlap (spec 008): `EXCLUDE USING gist` on party, type and `daterange(start_date, end_date, '[]')`, `WHERE status <> 'CANCELLED'`. Needs the `btree_gist` extension.
- `statement_items.sale_item_id` is `ON DELETE SET NULL` with `CHECK (released_at IS NOT NULL OR sale_item_id IS NOT NULL)`: a sale in an active statement cannot be deleted, a cancelled statement keeps its snapshot.
- The database does not block **editing** a sale in an active statement. The API checks that inside the transaction that updates the sale.
- Cancelling sets `status = CANCELLED` and `released_at` on every line in one transaction.
- Unique names compare `lower(btrim(name))`, as the frontend does.
- `customers.default_supplier_id` only prefills new sale lines. Changing it never changes existing sales; a line may use another supplier. This replaces the product brief, which said customers have no default supplier (user, 2026-12-22).
- `users` and `sessions` (spec 017) stand apart from the business tables. There are no roles, and no table records who changed what.
