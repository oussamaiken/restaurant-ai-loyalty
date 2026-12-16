export type RewardType = 'welcome' | 'birthday' | 'referral';
export type RewardStatus = 'active' | 'redeemed' | 'expired';
export type ChatRole = 'user' | 'assistant' | 'system';
export type BookingStatus = 'confirmed' | 'checked_in' | 'completed' | 'cancelled' | 'no_show';
export type TableShape = '2-seat' | '4-seat' | '6-seat' | 'round-vip' | 'station';
export type TableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning';
export type SlotAlertStatus = 'waiting' | 'notified' | 'booked' | 'cancelled';
export type BookingDepositStatus = 'none' | 'pending' | 'paid' | 'applied' | 'forfeited';
export type OrderType = 'dine_in' | 'takeaway';
export type TableOrderStatus = 'open' | 'paid' | 'void';
export type KitchenStage = 'received' | 'preparing' | 'ready' | 'picked_up';
export type PaymentMethod = 'cash' | 'card' | 'split';
export type PaymentTiming = 'pay_after' | 'pay_before';
export type AppLanguage = 'en' | 'hu';
export type OrderItemKitchenStatus = 'new' | 'preparing' | 'served';
export type StaffPayType = 'hourly' | 'daily' | 'monthly';
export type StaffPayoutFrequency = 'monthly' | 'every_10_days' | 'biweekly' | 'weekly' | 'daily';
export type StaffSalaryCalcMode = 'fixed' | 'schedule_hours';
export type StaffPaymentType = 'salary' | 'advance' | 'bonus';
export type StaffPaymentMethod = 'cash' | 'bank_transfer';
export type StaffScheduleStatus = 'scheduled' | 'completed' | 'absent' | 'day_off';
export type InventoryUnit = 'kg' | 'g' | 'L' | 'ml' | 'pcs';
export type ExpenseCategory =
  | 'supplier_stock'
  | 'utilities'
  | 'rent'
  | 'maintenance'
  | 'marketing'
  | 'other';
export type ExpensePaymentMethod = 'cash' | 'card' | 'bank_transfer';
export type VatMode = 'standard_hu' | 'aam';
export type NtakCategory = 'ETEL' | 'ALKOHOLMENTES' | 'ALKOHOLOS' | 'EGYEB';
export type SubscriptionPlan = 'starter' | 'professional' | 'ultimate';
export type RestaurantAccountStatus = 'active' | 'trial' | 'suspended';
export type BillingSource = 'stripe' | 'invoice_cash';

export type PlatformSetting = {
  key: string;
  value: string;
  updated_at: string;
};

export type DailyClosure = {
  id: string;
  restaurant_id: string;
  business_date: string;
  expected_cash: number;
  counted_cash: number;
  cash_difference: number;
  card_total: number;
  orders_total: number;
  nav_verified_count: number;
  ntak_snapshot: Record<string, unknown>;
  closed_by: string;
  closed_at: string;
  is_locked: boolean;
};

export type InventoryItem = {
  id: string;
  restaurant_id: string;
  name: string;
  unit: InventoryUnit;
  current_stock: number;
  min_stock_alert: number;
  unit_cost: number;
  supplier_name: string;
  updated_at: string;
};

export type MenuItemRecipe = {
  id: string;
  restaurant_id: string;
  menu_item_id: string;
  inventory_item_id: string;
  quantity_required: number;
};

export type BusinessExpense = {
  id: string;
  restaurant_id: string;
  expense_date: string;
  category: ExpenseCategory;
  vendor_name: string;
  invoice_number: string;
  amount: number;
  payment_method: ExpensePaymentMethod;
  receipt_image_url: string;
  restock_inventory_id: string | null;
  restock_quantity: number;
  notes: string;
  created_at: string;
};

export type DailyZReport = {
  id: string;
  restaurant_id: string;
  report_date: string;
  closed_by: string;
  opening_float: number;
  expected_cash_sales: number;
  counted_cash: number;
  cash_difference: number;
  card_sales_total: number;
  split_sales_total: number;
  total_orders_count: number;
  total_gross_sales: number;
  notes: string;
  closed_at: string;
};

export type StaffMember = {
  id: string;
  restaurant_id: string;
  full_name: string;
  role: string;
  phone: string;
  pin_code?: string;
  has_pin?: boolean;
  pay_type: StaffPayType;
  payout_frequency?: StaffPayoutFrequency;
  default_payment_method?: StaffPaymentMethod;
  salary_calc_mode?: StaffSalaryCalcMode;
  standard_daily_hours?: number;
  monthly_working_days?: number;
  base_rate: number;
  is_active: boolean;
  notes: string;
  created_at: string;
};

export type StaffWorkLog = {
  id: string;
  restaurant_id: string;
  staff_id: string;
  work_date: string;
  hours_worked: number;
  extra_hours?: number;
  overtime_multiplier?: number;
  shifts_count: number;
  tips_or_bonus: number;
  extra_money?: number;
  notes: string;
  created_at: string;
};

export type StaffSchedule = {
  id: string;
  restaurant_id: string;
  staff_id: string;
  shift_date: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  planned_hours: number;
  extra_hours: number;
  overtime_multiplier: number;
  extra_money: number;
  station: string;
  status: StaffScheduleStatus;
  notes: string;
  created_at: string;
};

export type StaffPayment = {
  id: string;
  restaurant_id: string;
  staff_id: string;
  payment_date: string;
  period_month: string;
  payment_type: StaffPaymentType;
  amount: number;
  payment_method: StaffPaymentMethod;
  notes: string;
  created_at: string;
};

export type TableOrderItem = {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  name: string;
  unit_price: number;
  quantity: number;
  notes: string;
  kitchen_status: OrderItemKitchenStatus;
  created_at: string;
};

export type TableOrder = {
  id: string;
  restaurant_id: string;
  table_id: string | null;
  table_label: string;
  tracking_code: string;
  order_type: OrderType;
  guest_name: string;
  guest_phone: string;
  customer_id: string | null;
  allergy_notes: string;
  status: TableOrderStatus;
  kitchen_stage: KitchenStage;
  subtotal: number;
  service_charge: number;
  total: number;
  payment_method: PaymentMethod | null;
  amount_tendered: number | null;
  change_due: number | null;
  stock_deducted?: boolean;
  vat_rate_percent?: number;
  net_amount?: number;
  vat_amount?: number;
  booking_id?: string | null;
  deposit_credited?: number;
  invoice_provider?: string | null;
  invoice_number?: string | null;
  invoice_pdf_url?: string | null;
  nav_status?: string | null;
  buyer_tax_number?: string | null;
  buyer_name?: string | null;
  buyer_address?: string | null;
  opened_at: string;
  ready_at: string | null;
  closed_at: string | null;
};

export type TableOrderWithItems = TableOrder & {
  items: TableOrderItem[];
};

export type SlotAlert = {
  id: string;
  restaurant_id: string;
  booking_date: string;
  time_slot: string;
  party_size: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  status: SlotAlertStatus;
  notified_at: string | null;
  created_at: string;
};

export type VenueTable = {
  id: string;
  restaurant_id: string;
  label: string;
  shape: TableShape;
  zone: string;
  capacity: number;
  x_pct: number;
  y_pct: number;
  rotation: number;
  status: TableStatus;
  seated_count?: number;
  active_guest_name: string | null;
  booking_id: string | null;
  reserved_time: string | null;
  updated_at: string;
};

export type Booking = {
  id: string;
  restaurant_id: string;
  customer_id: string | null;
  reference_code: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  booking_date: string;
  time_slot: string;
  party_size: number;
  service_or_table: string;
  notes: string;
  is_vip: boolean;
  status: BookingStatus;
  booking_source?: string;
  reminder_sent?: boolean;
  thank_you_sent?: boolean;
  deposit_required?: boolean;
  deposit_amount?: number;
  deposit_status?: BookingDepositStatus;
  deposit_payment_ref?: string;
  applied_order_id?: string | null;
  checked_in_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Restaurant = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  google_review_url: string;
  welcome_offer_text: string;
  staff_pin: string;
  timezone: string;
  currency: string;
  logo_url: string;
  cover_image_url: string;
  reservation_bg_url?: string | null;
  gamification_enabled: boolean;
  instagram_url: string;
  facebook_url: string;
  tiktok_url: string;
  owner_email: string;
  brand_primary_color: string;
  brand_accent_color: string;
  sender_name: string;
  twilio_sender_number: string;
  business_category?: string;
  booking_max_guests_per_slot?: number;
  booking_min_party_size?: number;
  booking_max_party_size?: number;
  booking_auto_assign_table?: boolean;
  booking_deposit_enabled?: boolean;
  booking_deposit_min_guests?: number;
  booking_deposit_amount?: number;
  booking_deposit_per_guest?: boolean;
  booking_deposit_cutoff_hours?: number;
  stripe_account_id?: string | null;
  stripe_onboarding_complete?: boolean;
  vat_dine_in_percent?: number;
  vat_takeaway_percent?: number;
  stamp_card_enabled?: boolean;
  stamp_card_target?: number;
  stamp_card_reward_title?: string;
  stamp_card_bg?: string;
  stamp_card_icon?: string;
  stamp_card_bg_overlay?: number;
  default_language?: AppLanguage;
  payment_timing?: PaymentTiming;
  branch_label?: string;
  is_primary?: boolean;
  group_name?: string;
  szamlazz_agent_key?: string | null;
  szamlazz_prefix?: string | null;
  vat_mode?: VatMode;
  ntak_reg_number?: string | null;
  subscription_plan?: SubscriptionPlan;
  max_branches?: number;
  status?: RestaurantAccountStatus;
  trial_ends_at?: string | null;
  billing_source?: BillingSource;
  created_at: string;
  updated_at: string;
};

export type PublicRestaurant = Pick<
  Restaurant,
  | 'id'
  | 'name'
  | 'slug'
  | 'google_review_url'
  | 'welcome_offer_text'
  | 'timezone'
  | 'currency'
  | 'logo_url'
  | 'cover_image_url'
  | 'reservation_bg_url'
  | 'gamification_enabled'
  | 'instagram_url'
  | 'facebook_url'
  | 'tiktok_url'
  | 'brand_primary_color'
  | 'brand_accent_color'
  | 'business_category'
  | 'booking_max_guests_per_slot'
  | 'booking_min_party_size'
  | 'booking_max_party_size'
  | 'booking_auto_assign_table'
  | 'booking_deposit_enabled'
  | 'booking_deposit_min_guests'
  | 'booking_deposit_amount'
  | 'booking_deposit_per_guest'
  | 'booking_deposit_cutoff_hours'
  | 'vat_dine_in_percent'
  | 'vat_takeaway_percent'
  | 'stamp_card_enabled'
  | 'stamp_card_target'
  | 'stamp_card_reward_title'
  | 'payment_timing'
  | 'branch_label'
  | 'is_primary'
  | 'group_name'
  | 'stamp_card_bg'
  | 'stamp_card_icon'
  | 'stamp_card_bg_overlay'
  | 'default_language'
  | 'subscription_plan'
  | 'max_branches'
>;

export type MenuItem = {
  id: string;
  restaurant_id: string;
  category: string;
  ntak_category?: NtakCategory;
  name: string;
  description: string;
  price: number;
  ingredients: string;
  allergens: string[];
  dietary_tags: string[];
  image_url: string;
  upsell_hint?: string;
  is_available: boolean;
  sort_order?: number;
  created_at: string;
};

export type Customer = {
  id: string;
  restaurant_id: string;
  full_name: string;
  phone: string | null;
  email: string;
  birth_month: number;
  birth_day: number;
  birth_year: number | null;
  loyalty_points: number;
  visit_count: number;
  referral_code: string;
  referred_by_customer_id: string | null;
  access_token: string;
  table_number: string | null;
  last_scan_at: string;
  feedback_requested: boolean;
  visit_stamps?: number;
  free_dishes_available?: number;
  wallet_pass_serial?: string | null;
  created_at: string;
};

export type Reward = {
  id: string;
  restaurant_id: string;
  customer_id: string;
  type: RewardType;
  code: string;
  description: string;
  status: RewardStatus;
  reminder_sent: boolean;
  expires_at: string;
  redeemed_at: string | null;
  created_at: string;
};

export type Feedback = {
  id: string;
  restaurant_id: string;
  customer_id: string | null;
  guest_name: string;
  guest_email: string;
  rating: number;
  comment: string;
  redirected_to_google: boolean;
  google_bonus_awarded: boolean;
  created_at: string;
};

export type ChatLog = {
  id: string;
  restaurant_id: string;
  customer_id: string | null;
  session_id: string | null;
  role: ChatRole;
  message: string;
  created_at: string;
};

export type QrScan = {
  id: string;
  restaurant_id: string;
  table_number: string | null;
  referral_code: string | null;
  customer_id: string | null;
  scanned_at: string;
};

export type WheelPrize = {
  id: string;
  restaurant_id: string;
  label: string;
  color: string;
  probability_weight: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
};

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled';

export type Subscription = {
  id: string;
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan_tier: string;
  status: SubscriptionStatus;
  max_restaurants: number;
  is_super_admin: boolean;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
};

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      restaurants: {
        Row: Restaurant;
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          slug: string;
          google_review_url?: string;
          welcome_offer_text?: string;
          staff_pin?: string;
          timezone?: string;
          currency?: string;
          logo_url?: string;
          cover_image_url?: string;
          reservation_bg_url?: string | null;
          gamification_enabled?: boolean;
          instagram_url?: string;
          facebook_url?: string;
          tiktok_url?: string;
          owner_email?: string;
          brand_primary_color?: string;
          brand_accent_color?: string;
          sender_name?: string;
          twilio_sender_number?: string;
          business_category?: string;
          booking_max_guests_per_slot?: number;
          booking_min_party_size?: number;
          booking_max_party_size?: number;
          booking_auto_assign_table?: boolean;
          booking_deposit_enabled?: boolean;
          booking_deposit_min_guests?: number;
          booking_deposit_amount?: number;
          booking_deposit_per_guest?: boolean;
          booking_deposit_cutoff_hours?: number;
          stripe_account_id?: string | null;
          stripe_onboarding_complete?: boolean;
          vat_dine_in_percent?: number;
          vat_takeaway_percent?: number;
          stamp_card_enabled?: boolean;
          stamp_card_target?: number;
          stamp_card_reward_title?: string;
          stamp_card_bg?: string;
          stamp_card_icon?: string;
          stamp_card_bg_overlay?: number;
          default_language?: AppLanguage;
          payment_timing?: PaymentTiming;
          branch_label?: string;
          is_primary?: boolean;
          group_name?: string;
          szamlazz_agent_key?: string | null;
          szamlazz_prefix?: string | null;
          vat_mode?: VatMode;
          ntak_reg_number?: string | null;
          subscription_plan?: SubscriptionPlan;
          max_branches?: number;
          status?: RestaurantAccountStatus;
          trial_ends_at?: string | null;
          billing_source?: BillingSource;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<{
          id: string;
          owner_id: string;
          name: string;
          slug: string;
          google_review_url: string;
          welcome_offer_text: string;
          staff_pin: string;
          timezone: string;
          currency: string;
          logo_url: string;
          cover_image_url: string;
          reservation_bg_url: string | null;
          gamification_enabled: boolean;
          instagram_url: string;
          facebook_url: string;
          tiktok_url: string;
          owner_email: string;
          brand_primary_color: string;
          brand_accent_color: string;
          sender_name: string;
          twilio_sender_number: string;
          business_category: string;
          booking_max_guests_per_slot: number;
          booking_min_party_size: number;
          booking_max_party_size: number;
          booking_auto_assign_table: boolean;
          booking_deposit_enabled: boolean;
          booking_deposit_min_guests: number;
          booking_deposit_amount: number;
          booking_deposit_per_guest: boolean;
          booking_deposit_cutoff_hours: number;
          stripe_account_id: string | null;
          stripe_onboarding_complete: boolean;
          vat_dine_in_percent: number;
          vat_takeaway_percent: number;
          stamp_card_enabled: boolean;
          stamp_card_target: number;
          stamp_card_reward_title: string;
          stamp_card_bg: string;
          stamp_card_icon: string;
          stamp_card_bg_overlay: number;
          default_language: AppLanguage;
          payment_timing: PaymentTiming;
          branch_label: string;
          is_primary: boolean;
          group_name: string;
          szamlazz_agent_key: string | null;
          szamlazz_prefix: string | null;
          vat_mode: VatMode;
          ntak_reg_number: string | null;
          subscription_plan: SubscriptionPlan;
          max_branches: number;
          status: RestaurantAccountStatus;
          trial_ends_at: string | null;
          billing_source: BillingSource;
          created_at: string;
          updated_at: string;
        }>;
        Relationships: [];
      };
      menu_items: {
        Row: MenuItem;
        Insert: {
          id?: string;
          restaurant_id: string;
          category: string;
          name: string;
          description?: string;
          price: number;
          ingredients?: string;
          allergens?: string[];
          dietary_tags?: string[];
          image_url?: string;
          upsell_hint?: string;
          is_available?: boolean;
          sort_order?: number;
          ntak_category?: NtakCategory;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          category: string;
          name: string;
          description: string;
          price: number;
          ingredients: string;
          allergens: string[];
          dietary_tags: string[];
          image_url: string;
          upsell_hint: string;
          is_available: boolean;
          sort_order: number;
          ntak_category: NtakCategory;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'menu_items_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      customers: {
        Row: Customer;
        Insert: {
          id?: string;
          restaurant_id: string;
          full_name: string;
          phone?: string | null;
          email: string;
          birth_month: number;
          birth_day: number;
          birth_year?: number | null;
          loyalty_points?: number;
          visit_count?: number;
          referral_code: string;
          referred_by_customer_id?: string | null;
          access_token: string;
          table_number?: string | null;
          last_scan_at?: string;
          feedback_requested?: boolean;
          visit_stamps?: number;
          free_dishes_available?: number;
          wallet_pass_serial?: string | null;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          full_name: string;
          phone: string | null;
          email: string;
          birth_month: number;
          birth_day: number;
          birth_year: number | null;
          loyalty_points: number;
          visit_count: number;
          referral_code: string;
          referred_by_customer_id: string | null;
          access_token: string;
          table_number: string | null;
          last_scan_at: string;
          feedback_requested: boolean;
          visit_stamps: number;
          free_dishes_available: number;
          wallet_pass_serial: string | null;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'customers_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      rewards: {
        Row: Reward;
        Insert: {
          id?: string;
          restaurant_id: string;
          customer_id: string;
          type: RewardType;
          code: string;
          description: string;
          status?: RewardStatus;
          reminder_sent?: boolean;
          expires_at: string;
          redeemed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          customer_id: string;
          type: RewardType;
          code: string;
          description: string;
          status: RewardStatus;
          reminder_sent: boolean;
          expires_at: string;
          redeemed_at: string | null;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'rewards_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rewards_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      feedback: {
        Row: Feedback;
        Insert: {
          id?: string;
          restaurant_id: string;
          customer_id?: string | null;
          guest_name?: string;
          guest_email?: string;
          rating: number;
          comment?: string;
          redirected_to_google?: boolean;
          google_bonus_awarded?: boolean;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          customer_id: string | null;
          guest_name: string;
          guest_email: string;
          rating: number;
          comment: string;
          redirected_to_google: boolean;
          google_bonus_awarded: boolean;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'feedback_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          }
        ];
      };
      chat_logs: {
        Row: ChatLog;
        Insert: {
          id?: string;
          restaurant_id: string;
          customer_id?: string | null;
          session_id?: string | null;
          role: ChatRole;
          message: string;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          customer_id: string | null;
          session_id: string | null;
          role: ChatRole;
          message: string;
          created_at: string;
        }>;
        Relationships: [];
      };
      qr_scans: {
        Row: QrScan;
        Insert: {
          id?: string;
          restaurant_id: string;
          table_number?: string | null;
          referral_code?: string | null;
          customer_id?: string | null;
          scanned_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          table_number: string | null;
          referral_code: string | null;
          customer_id: string | null;
          scanned_at: string;
        }>;
        Relationships: [];
      };
      wheel_prizes: {
        Row: WheelPrize;
        Insert: {
          id?: string;
          restaurant_id: string;
          label: string;
          color?: string;
          probability_weight?: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          label: string;
          color: string;
          probability_weight: number;
          is_active: boolean;
          sort_order: number;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'wheel_prizes_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      subscriptions: {
        Row: Subscription;
        Insert: {
          id?: string;
          user_id: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          plan_tier?: string;
          status?: SubscriptionStatus;
          max_restaurants?: number;
          is_super_admin?: boolean;
          current_period_end?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<{
          id: string;
          user_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          plan_tier: string;
          status: SubscriptionStatus;
          max_restaurants: number;
          is_super_admin: boolean;
          current_period_end: string | null;
          created_at: string;
          updated_at: string;
        }>;
        Relationships: [];
      };
      bookings: {
        Row: Booking;
        Insert: {
          id?: string;
          restaurant_id: string;
          customer_id?: string | null;
          reference_code: string;
          guest_name: string;
          guest_phone?: string;
          guest_email?: string;
          booking_date?: string;
          time_slot: string;
          party_size?: number;
          service_or_table?: string;
          notes?: string;
          is_vip?: boolean;
          status?: BookingStatus;
          booking_source?: string;
          reminder_sent?: boolean;
          thank_you_sent?: boolean;
          deposit_required?: boolean;
          deposit_amount?: number;
          deposit_status?: BookingDepositStatus;
          deposit_payment_ref?: string;
          applied_order_id?: string | null;
          checked_in_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          customer_id: string | null;
          reference_code: string;
          guest_name: string;
          guest_phone: string;
          guest_email: string;
          booking_date: string;
          time_slot: string;
          party_size: number;
          service_or_table: string;
          notes: string;
          is_vip: boolean;
          status: BookingStatus;
          booking_source: string;
          reminder_sent: boolean;
          thank_you_sent: boolean;
          deposit_required: boolean;
          deposit_amount: number;
          deposit_status: BookingDepositStatus;
          deposit_payment_ref: string;
          applied_order_id: string | null;
          checked_in_at: string | null;
          created_at: string;
          updated_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'bookings_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      venue_tables: {
        Row: VenueTable;
        Insert: {
          id?: string;
          restaurant_id: string;
          label: string;
          shape?: TableShape;
          zone?: string;
          capacity?: number;
          x_pct?: number;
          y_pct?: number;
          rotation?: number;
          status?: TableStatus;
          seated_count?: number;
          active_guest_name?: string | null;
          booking_id?: string | null;
          reserved_time?: string | null;
          updated_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          label: string;
          shape: TableShape;
          zone: string;
          capacity: number;
          x_pct: number;
          y_pct: number;
          rotation: number;
          status: TableStatus;
          seated_count: number;
          active_guest_name: string | null;
          booking_id: string | null;
          reserved_time: string | null;
          updated_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'venue_tables_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      slot_alerts: {
        Row: SlotAlert;
        Insert: {
          id?: string;
          restaurant_id: string;
          booking_date: string;
          time_slot: string;
          party_size?: number;
          guest_name: string;
          guest_email: string;
          guest_phone?: string;
          status?: SlotAlertStatus;
          notified_at?: string | null;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          booking_date: string;
          time_slot: string;
          party_size: number;
          guest_name: string;
          guest_email: string;
          guest_phone: string;
          status: SlotAlertStatus;
          notified_at: string | null;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'slot_alerts_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      table_orders: {
        Row: TableOrder;
        Insert: {
          id?: string;
          restaurant_id: string;
          table_id?: string | null;
          table_label: string;
          tracking_code: string;
          order_type?: OrderType;
          guest_name?: string;
          guest_phone?: string;
          customer_id?: string | null;
          allergy_notes?: string;
          status?: TableOrderStatus;
          kitchen_stage?: KitchenStage;
          subtotal?: number;
          service_charge?: number;
          total?: number;
          payment_method?: PaymentMethod | null;
          amount_tendered?: number | null;
          change_due?: number | null;
          stock_deducted?: boolean;
          vat_rate_percent?: number;
          net_amount?: number;
          vat_amount?: number;
          booking_id?: string | null;
          deposit_credited?: number;
          invoice_provider?: string | null;
          invoice_number?: string | null;
          invoice_pdf_url?: string | null;
          nav_status?: string | null;
          buyer_tax_number?: string | null;
          buyer_name?: string | null;
          buyer_address?: string | null;
          opened_at?: string;
          ready_at?: string | null;
          closed_at?: string | null;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          table_id: string | null;
          table_label: string;
          tracking_code: string;
          order_type: OrderType;
          guest_name: string;
          guest_phone: string;
          customer_id: string | null;
          allergy_notes: string;
          status: TableOrderStatus;
          kitchen_stage: KitchenStage;
          subtotal: number;
          service_charge: number;
          total: number;
          payment_method: PaymentMethod | null;
          amount_tendered: number | null;
          change_due: number | null;
          stock_deducted?: boolean;
          vat_rate_percent?: number;
          net_amount?: number;
          vat_amount?: number;
          booking_id?: string | null;
          deposit_credited?: number;
          invoice_provider?: string | null;
          invoice_number?: string | null;
          invoice_pdf_url?: string | null;
          nav_status?: string | null;
          buyer_tax_number?: string | null;
          buyer_name?: string | null;
          buyer_address?: string | null;
          opened_at: string;
          ready_at: string | null;
          closed_at: string | null;
        }>;
        Relationships: [
          {
            foreignKeyName: 'table_orders_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      table_order_items: {
        Row: TableOrderItem;
        Insert: {
          id?: string;
          order_id: string;
          menu_item_id?: string | null;
          name: string;
          unit_price: number;
          quantity?: number;
          notes?: string;
          kitchen_status?: OrderItemKitchenStatus;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          order_id: string;
          menu_item_id: string | null;
          name: string;
          unit_price: number;
          quantity: number;
          notes: string;
          kitchen_status: OrderItemKitchenStatus;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'table_order_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'table_orders';
            referencedColumns: ['id'];
          }
        ];
      };
      staff_members: {
        Row: StaffMember;
        Insert: {
          id?: string;
          restaurant_id: string;
          full_name: string;
          role?: string;
          phone?: string;
          pin_code?: string;
          pay_type?: StaffPayType;
          payout_frequency?: StaffPayoutFrequency;
          default_payment_method?: StaffPaymentMethod;
          salary_calc_mode?: StaffSalaryCalcMode;
          standard_daily_hours?: number;
          monthly_working_days?: number;
          base_rate?: number;
          is_active?: boolean;
          notes?: string;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          full_name: string;
          role: string;
          phone: string;
          pin_code: string;
          pay_type: StaffPayType;
          payout_frequency: StaffPayoutFrequency;
          default_payment_method: StaffPaymentMethod;
          salary_calc_mode: StaffSalaryCalcMode;
          standard_daily_hours: number;
          monthly_working_days: number;
          base_rate: number;
          is_active: boolean;
          notes: string;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'staff_members_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      staff_work_logs: {
        Row: StaffWorkLog;
        Insert: {
          id?: string;
          restaurant_id: string;
          staff_id: string;
          work_date?: string;
          hours_worked?: number;
          extra_hours?: number;
          overtime_multiplier?: number;
          shifts_count?: number;
          tips_or_bonus?: number;
          extra_money?: number;
          notes?: string;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          staff_id: string;
          work_date: string;
          hours_worked: number;
          extra_hours: number;
          overtime_multiplier: number;
          shifts_count: number;
          tips_or_bonus: number;
          extra_money: number;
          notes: string;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'staff_work_logs_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      staff_schedules: {
        Row: StaffSchedule;
        Insert: {
          id?: string;
          restaurant_id: string;
          staff_id: string;
          shift_date: string;
          start_time?: string;
          end_time?: string;
          break_minutes?: number;
          planned_hours?: number;
          extra_hours?: number;
          overtime_multiplier?: number;
          extra_money?: number;
          station?: string;
          status?: StaffScheduleStatus;
          notes?: string;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          staff_id: string;
          shift_date: string;
          start_time: string;
          end_time: string;
          break_minutes: number;
          planned_hours: number;
          extra_hours: number;
          overtime_multiplier: number;
          extra_money: number;
          station: string;
          status: StaffScheduleStatus;
          notes: string;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'staff_schedules_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      staff_payments: {
        Row: StaffPayment;
        Insert: {
          id?: string;
          restaurant_id: string;
          staff_id: string;
          payment_date?: string;
          period_month: string;
          payment_type?: StaffPaymentType;
          amount?: number;
          payment_method?: StaffPaymentMethod;
          notes?: string;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          staff_id: string;
          payment_date: string;
          period_month: string;
          payment_type: StaffPaymentType;
          amount: number;
          payment_method: StaffPaymentMethod;
          notes: string;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'staff_payments_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      inventory_items: {
        Row: InventoryItem;
        Insert: {
          id?: string;
          restaurant_id: string;
          name: string;
          unit?: InventoryUnit;
          current_stock?: number;
          min_stock_alert?: number;
          unit_cost?: number;
          supplier_name?: string;
          updated_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          name: string;
          unit: InventoryUnit;
          current_stock: number;
          min_stock_alert: number;
          unit_cost: number;
          supplier_name: string;
          updated_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'inventory_items_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      menu_item_recipes: {
        Row: MenuItemRecipe;
        Insert: {
          id?: string;
          restaurant_id: string;
          menu_item_id: string;
          inventory_item_id: string;
          quantity_required?: number;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          menu_item_id: string;
          inventory_item_id: string;
          quantity_required: number;
        }>;
        Relationships: [
          {
            foreignKeyName: 'menu_item_recipes_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      business_expenses: {
        Row: BusinessExpense;
        Insert: {
          id?: string;
          restaurant_id: string;
          expense_date?: string;
          category?: ExpenseCategory;
          vendor_name: string;
          invoice_number?: string;
          amount?: number;
          payment_method?: ExpensePaymentMethod;
          receipt_image_url?: string;
          restock_inventory_id?: string | null;
          restock_quantity?: number;
          notes?: string;
          created_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          expense_date: string;
          category: ExpenseCategory;
          vendor_name: string;
          invoice_number: string;
          amount: number;
          payment_method: ExpensePaymentMethod;
          receipt_image_url: string;
          restock_inventory_id: string | null;
          restock_quantity: number;
          notes: string;
          created_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'business_expenses_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      daily_z_reports: {
        Row: DailyZReport;
        Insert: {
          id?: string;
          restaurant_id: string;
          report_date?: string;
          closed_by?: string;
          opening_float?: number;
          expected_cash_sales?: number;
          counted_cash?: number;
          cash_difference?: number;
          card_sales_total?: number;
          split_sales_total?: number;
          total_orders_count?: number;
          total_gross_sales?: number;
          notes?: string;
          closed_at?: string;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          report_date: string;
          closed_by: string;
          opening_float: number;
          expected_cash_sales: number;
          counted_cash: number;
          cash_difference: number;
          card_sales_total: number;
          split_sales_total: number;
          total_orders_count: number;
          total_gross_sales: number;
          notes: string;
          closed_at: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'daily_z_reports_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      daily_closures: {
        Row: DailyClosure;
        Insert: {
          id?: string;
          restaurant_id: string;
          business_date: string;
          expected_cash?: number;
          counted_cash?: number;
          cash_difference?: number;
          card_total?: number;
          orders_total?: number;
          nav_verified_count?: number;
          ntak_snapshot?: Record<string, unknown>;
          closed_by?: string;
          closed_at?: string;
          is_locked?: boolean;
        };
        Update: Partial<{
          id: string;
          restaurant_id: string;
          business_date: string;
          expected_cash: number;
          counted_cash: number;
          cash_difference: number;
          card_total: number;
          orders_total: number;
          nav_verified_count: number;
          ntak_snapshot: Record<string, unknown>;
          closed_by: string;
          closed_at: string;
          is_locked: boolean;
        }>;
        Relationships: [
          {
            foreignKeyName: 'daily_closures_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          }
        ];
      };
      platform_settings: {
        Row: PlatformSetting;
        Insert: {
          key: string;
          value?: string;
          updated_at?: string;
        };
        Update: Partial<{
          key: string;
          value: string;
          updated_at: string;
        }>;
        Relationships: [];
      };
    };
    Views: {
      public_restaurants: {
        Row: PublicRestaurant;
        Relationships: [];
      };
    };
    Functions: {
      award_customer_loyalty: {
        Args: {
          p_customer_id: string;
          p_points: number;
          p_visits?: number;
        };
        Returns: Customer;
      };
      redeem_reward_atomic: {
        Args: {
          p_restaurant_id: string;
          p_code: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
