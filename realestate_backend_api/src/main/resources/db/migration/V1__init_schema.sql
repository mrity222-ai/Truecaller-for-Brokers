-- V1__init_schema.sql
-- Full PostgreSQL 16 schema matching all 9 JPA entities for Real Estate CRM

CREATE TABLE companies (
    id                       UUID         NOT NULL,
    company_name             VARCHAR(150) NOT NULL,
    rera_registration_number VARCHAR(60),
    cloud_sync_enforced      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at               TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_companies PRIMARY KEY (id)
);

CREATE TABLE broker_users (
    id              UUID         NOT NULL,
    company_id      UUID         NOT NULL,
    full_name       VARCHAR(100) NOT NULL,
    phone_number    VARCHAR(20)  NOT NULL,
    role            VARCHAR(30)  NOT NULL DEFAULT 'BROKER',
    local_only_mode BOOLEAN      NOT NULL DEFAULT FALSE,
    pin_or_password VARCHAR(100) NOT NULL,
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    last_synced_at  TIMESTAMP(6),
    created_at      TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_broker_users PRIMARY KEY (id),
    CONSTRAINT uk_broker_users_phone UNIQUE (phone_number),
    CONSTRAINT fk_broker_users_company FOREIGN KEY (company_id) REFERENCES companies (id)
);

CREATE TABLE client_leads (
    id                     UUID             NOT NULL,
    company_id             UUID             NOT NULL,
    broker_id              UUID             NOT NULL,
    client_name            VARCHAR(120)     NOT NULL,
    client_phone           VARCHAR(30)      NOT NULL,
    current_stage_id       VARCHAR(50)      NOT NULL,
    budget_inr             DOUBLE PRECISION NOT NULL,
    preferred_location     VARCHAR(150),
    inventory_type         VARCHAR(50),
    custom_stage_data_json TEXT,
    sync_version           INTEGER          NOT NULL DEFAULT 1,
    last_contacted_at      TIMESTAMP(6),
    created_at             TIMESTAMP(6)     NOT NULL,
    updated_at             TIMESTAMP(6)     NOT NULL,
    CONSTRAINT pk_client_leads PRIMARY KEY (id)
);

CREATE INDEX idx_lead_phone ON client_leads (client_phone);
CREATE INDEX idx_lead_company ON client_leads (company_id);

CREATE TABLE lead_interactions (
    id               UUID         NOT NULL,
    lead_id          UUID         NOT NULL,
    broker_id        UUID         NOT NULL,
    client_phone     VARCHAR(30)  NOT NULL,
    duration_seconds INTEGER      NOT NULL DEFAULT 0,
    hindi_summary    TEXT,
    action_item      VARCHAR(255),
    follow_up_date   TIMESTAMP(6),
    created_at       TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_lead_interactions PRIMARY KEY (id)
);

CREATE INDEX idx_interaction_lead ON lead_interactions (lead_id);

CREATE TABLE inventory_units (
    id                UUID             NOT NULL,
    company_id        UUID             NOT NULL,
    broker_id         UUID,
    project_name      VARCHAR(120)     NOT NULL,
    unit_number       VARCHAR(50)      NOT NULL,
    unit_type         VARCHAR(40)      NOT NULL,
    super_area_sqft   DOUBLE PRECISION NOT NULL,
    asking_price_inr  DOUBLE PRECISION NOT NULL,
    status            VARCHAR(30)      NOT NULL DEFAULT 'AVAILABLE',
    location          VARCHAR(150),
    custom_specs_json TEXT,
    image_urls_json   TEXT,
    price_locked      BOOLEAN          NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMP(6)     NOT NULL,
    CONSTRAINT pk_inventory_units PRIMARY KEY (id)
);

CREATE INDEX idx_inventory_company ON inventory_units (company_id);

CREATE TABLE booking_orders (
    id               UUID             NOT NULL,
    company_id       UUID             NOT NULL,
    order_number     VARCHAR(40)      NOT NULL,
    unit_id          UUID,
    lead_id          UUID,
    broker_id        UUID,
    customer_name    VARCHAR(120)     NOT NULL,
    property_label   VARCHAR(160)     NOT NULL,
    deal_amount_inr  DOUBLE PRECISION NOT NULL,
    token_amount_inr DOUBLE PRECISION NOT NULL,
    status           VARCHAR(30)      NOT NULL,
    notes            TEXT,
    created_at       TIMESTAMP(6)     NOT NULL,
    CONSTRAINT pk_booking_orders PRIMARY KEY (id)
);

CREATE TABLE booking_transactions (
    id               UUID             NOT NULL,
    company_id       UUID             NOT NULL,
    order_id         UUID,
    broker_id        UUID,
    reference_code   VARCHAR(50)      NOT NULL,
    payer_name       VARCHAR(120)     NOT NULL,
    transaction_type VARCHAR(40)      NOT NULL,
    payment_mode     VARCHAR(30)      NOT NULL,
    amount_inr       DOUBLE PRECISION NOT NULL,
    status           VARCHAR(30)      NOT NULL,
    transaction_date DATE             NOT NULL,
    notes            TEXT,
    created_at       TIMESTAMP(6)     NOT NULL,
    CONSTRAINT pk_booking_transactions PRIMARY KEY (id)
);

CREATE TABLE schedule_events (
    id            UUID         NOT NULL,
    company_id    UUID         NOT NULL,
    broker_id     UUID,
    lead_id       UUID,
    title         VARCHAR(160) NOT NULL,
    category      VARCHAR(50)  NOT NULL,
    schedule_type VARCHAR(50)  NOT NULL,
    event_date    DATE         NOT NULL,
    start_time    VARCHAR(10)  NOT NULL,
    end_time      VARCHAR(10)  NOT NULL,
    participants  VARCHAR(250),
    notes         TEXT,
    created_at    TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_schedule_events PRIMARY KEY (id)
);

CREATE TABLE story_links (
    id                   UUID         NOT NULL,
    unit_id              UUID         NOT NULL,
    broker_id            UUID         NOT NULL,
    short_code           VARCHAR(20)  NOT NULL,
    view_count           INTEGER      NOT NULL DEFAULT 0,
    whatsapp_click_count INTEGER      NOT NULL DEFAULT 0,
    expires_at           TIMESTAMP(6),
    created_at           TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_story_links PRIMARY KEY (id),
    CONSTRAINT uk_story_links_short_code UNIQUE (short_code)
);

CREATE UNIQUE INDEX idx_story_short_code ON story_links (short_code);
