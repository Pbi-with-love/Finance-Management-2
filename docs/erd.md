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

    sales {
        uuid id PK
        uuid customer_id FK
        date sale_date
        text note "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    sale_items {
        uuid id PK
        uuid sale_id FK
        uuid supplier_id FK "mặc định lấy từ customer, sửa được"
        uuid seafood_id FK
        decimal sold_quantity "12,3 - lớn hơn 0"
        decimal dead_quantity "12,3 - default 0, nhỏ hơn hoặc bằng sold"
        bigint unit_price "VND, lớn hơn hoặc bằng 0"
        timestamptz created_at
        timestamptz updated_at
    }

    seafood_dead {
        uuid id PK
        uuid supplier_id FK
        uuid seafood_id FK
        date record_date
        decimal dead_quantity "12,3 - lớn hơn 0"
        bigint unit_price "giá đối soát xưởng"
        text note "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    seafood_dead_items {
        uuid id PK
        uuid seafood_dead_id FK "UK cùng sale_item_id"
        uuid sale_item_id FK
        decimal allocated_quantity "12,3 - lớn hơn 0"
        timestamptz created_at
    }

    statements {
        uuid id PK
        enum type "CUSTOMER | SUPPLIER"
        uuid customer_id FK "nullable - CHECK theo type"
        uuid supplier_id FK "nullable - CHECK theo type"
        varchar party_name "snapshot tên lúc chốt"
        date start_date
        date end_date
        bigint total_amount
        enum status "CLOSED | SETTLED | CANCELLED"
        timestamptz closed_at
        timestamptz settled_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    statement_items {
        uuid id PK
        uuid statement_id FK
        uuid sale_item_id FK "nullable - partial UK khi chưa released"
        uuid seafood_dead_id FK "nullable - partial UK khi chưa released"
        date transaction_date "snapshot"
        varchar seafood_name "snapshot"
        decimal quantity "snapshot"
        decimal dead_quantity "snapshot, = 0 với bảng kê xưởng"
        bigint unit_price "snapshot"
        bigint amount "snapshot"
        timestamptz released_at "nullable - set khi hủy chốt"
    }

    customers ||--o{ sales : "có phiếu bán"
    sales ||--|{ sale_items : "gồm các dòng"
    suppliers ||--o{ sale_items : "cung cấp"
    seafood ||--o{ sale_items : "loại hải sản"

    suppliers ||--o{ seafood_dead : "chịu hàng chết"
    seafood ||--o{ seafood_dead : "loại hải sản"
    seafood_dead ||--o{ seafood_dead_items : "truy xuất nguồn"
    sale_items ||--o{ seafood_dead_items : "phân bổ lượng chết"

    customers |o--o{ statements : "bảng kê khách"
    suppliers |o--o{ statements : "bảng kê xưởng"
    statements ||--|{ statement_items : "chi tiết snapshot"
    sale_items |o--o{ statement_items : "nguồn giao dịch bán"
    seafood_dead |o--o{ statement_items : "nguồn phiếu chết"
```
