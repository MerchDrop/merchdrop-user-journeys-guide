export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      artist_follows: {
        Row: {
          artist_id: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          artist_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          artist_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "artist_follows_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artist_follows_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "public_artist_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      artist_profiles: {
        Row: {
          approval_date: string | null
          artist_name: string
          artist_slug: string
          brand_colors: Json | null
          commission_rate: number | null
          created_at: string
          id: string
          status: string | null
          total_earnings: number | null
          total_sales: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          approval_date?: string | null
          artist_name: string
          artist_slug: string
          brand_colors?: Json | null
          commission_rate?: number | null
          created_at?: string
          id?: string
          status?: string | null
          total_earnings?: number | null
          total_sales?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_date?: string | null
          artist_name?: string
          artist_slug?: string
          brand_colors?: Json | null
          commission_rate?: number | null
          created_at?: string
          id?: string
          status?: string | null
          total_earnings?: number | null
          total_sales?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "artist_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artist_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          expires_at: string | null
          id: string
          min_spend: number
          type: string
          usage_limit: number | null
          used_count: number
          value: number
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          min_spend?: number
          type: string
          usage_limit?: number | null
          used_count?: number
          value: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          min_spend?: number
          type?: string
          usage_limit?: number | null
          used_count?: number
          value?: number
        }
        Relationships: []
      }
      designer_payouts: {
        Row: {
          amount: number
          created_at: string
          currency: string | null
          designer_id: string
          id: string
          net_amount: number
          payment_method: string | null
          payment_reference: string | null
          processed_at: string | null
          processing_fee: number | null
          status: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          currency?: string | null
          designer_id: string
          id?: string
          net_amount: number
          payment_method?: string | null
          payment_reference?: string | null
          processed_at?: string | null
          processing_fee?: number | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string | null
          designer_id?: string
          id?: string
          net_amount?: number
          payment_method?: string | null
          payment_reference?: string | null
          processed_at?: string | null
          processing_fee?: number | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "designer_payouts_designer_id_fkey"
            columns: ["designer_id"]
            isOneToOne: false
            referencedRelation: "designer_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      designer_profiles: {
        Row: {
          approved_designs: number | null
          bio: string | null
          created_at: string
          declined_designs: number | null
          designer_name: string
          id: string
          pending_designs: number | null
          status: string | null
          total_designs: number | null
          total_earnings: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          approved_designs?: number | null
          bio?: string | null
          created_at?: string
          declined_designs?: number | null
          designer_name: string
          id?: string
          pending_designs?: number | null
          status?: string | null
          total_designs?: number | null
          total_earnings?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_designs?: number | null
          bio?: string | null
          created_at?: string
          declined_designs?: number | null
          designer_name?: string
          id?: string
          pending_designs?: number | null
          status?: string | null
          total_designs?: number | null
          total_earnings?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      designs: {
        Row: {
          admin_feedback: string | null
          approved_at: string | null
          approved_by: string | null
          artist_id: string
          created_at: string
          description: string | null
          designer_id: string
          file_urls: string[]
          id: string
          revenue_generated: number | null
          status: string | null
          title: string
          updated_at: string
        }
        Insert: {
          admin_feedback?: string | null
          approved_at?: string | null
          approved_by?: string | null
          artist_id: string
          created_at?: string
          description?: string | null
          designer_id: string
          file_urls?: string[]
          id?: string
          revenue_generated?: number | null
          status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          admin_feedback?: string | null
          approved_at?: string | null
          approved_by?: string | null
          artist_id?: string
          created_at?: string
          description?: string | null
          designer_id?: string
          file_urls?: string[]
          id?: string
          revenue_generated?: number | null
          status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "designs_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designs_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "public_artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designs_designer_id_fkey"
            columns: ["designer_id"]
            isOneToOne: false
            referencedRelation: "designer_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          email: string
          id: string
          is_active: boolean
          subscribed_at: string
        }
        Insert: {
          email: string
          id?: string
          is_active?: boolean
          subscribed_at?: string
        }
        Update: {
          email?: string
          id?: string
          is_active?: boolean
          subscribed_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          artist_id: string
          created_at: string
          id: string
          order_id: string
          product_id: string
          product_variant: Json | null
          quantity: number
          total_price: number
          unit_price: number
        }
        Insert: {
          artist_id: string
          created_at?: string
          id?: string
          order_id: string
          product_id: string
          product_variant?: Json | null
          quantity?: number
          total_price: number
          unit_price: number
        }
        Update: {
          artist_id?: string
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string
          product_variant?: Json | null
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "public_artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          changed_by_name: string
          created_at: string
          from_status: string | null
          id: string
          order_id: string
          to_status: string
        }
        Insert: {
          changed_by?: string | null
          changed_by_name?: string
          created_at?: string
          from_status?: string | null
          id?: string
          order_id: string
          to_status: string
        }
        Update: {
          changed_by?: string | null
          changed_by_name?: string
          created_at?: string
          from_status?: string | null
          id?: string
          order_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          account_email: string | null
          auto_create_account: boolean
          billing_address: Json | null
          carrier_name: string | null
          completed_at: string | null
          coupon_code: string | null
          coupon_redeemed_at: string | null
          created_at: string
          currency: string | null
          customer_email: string | null
          delivered_at: string | null
          discount_amount: number
          id: string
          needs_attention: boolean
          order_number: string
          paid_at: string | null
          payment_provider: string | null
          payment_reference: string | null
          payment_status: string | null
          reminder_sent_at: string | null
          return_reason: string | null
          return_requested_at: string | null
          review_requested_at: string | null
          shipped_at: string | null
          shipping_address: Json
          shipping_cost: number | null
          status: string | null
          stock_decremented_at: string | null
          subtotal: number
          tax_amount: number | null
          total_amount: number
          tracking_number: string | null
          updated_at: string
          user_id: string | null
          view_token: string
        }
        Insert: {
          account_email?: string | null
          auto_create_account?: boolean
          billing_address?: Json | null
          carrier_name?: string | null
          completed_at?: string | null
          coupon_code?: string | null
          coupon_redeemed_at?: string | null
          created_at?: string
          currency?: string | null
          customer_email?: string | null
          delivered_at?: string | null
          discount_amount?: number
          id?: string
          needs_attention?: boolean
          order_number: string
          paid_at?: string | null
          payment_provider?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          reminder_sent_at?: string | null
          return_reason?: string | null
          return_requested_at?: string | null
          review_requested_at?: string | null
          shipped_at?: string | null
          shipping_address: Json
          shipping_cost?: number | null
          status?: string | null
          stock_decremented_at?: string | null
          subtotal: number
          tax_amount?: number | null
          total_amount: number
          tracking_number?: string | null
          updated_at?: string
          user_id?: string | null
          view_token?: string
        }
        Update: {
          account_email?: string | null
          auto_create_account?: boolean
          billing_address?: Json | null
          carrier_name?: string | null
          completed_at?: string | null
          coupon_code?: string | null
          coupon_redeemed_at?: string | null
          created_at?: string
          currency?: string | null
          customer_email?: string | null
          delivered_at?: string | null
          discount_amount?: number
          id?: string
          needs_attention?: boolean
          order_number?: string
          paid_at?: string | null
          payment_provider?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          reminder_sent_at?: string | null
          return_reason?: string | null
          return_requested_at?: string | null
          review_requested_at?: string | null
          shipped_at?: string | null
          shipping_address?: Json
          shipping_cost?: number | null
          status?: string | null
          stock_decremented_at?: string | null
          subtotal?: number
          tax_amount?: number | null
          total_amount?: number
          tracking_number?: string | null
          updated_at?: string
          user_id?: string | null
          view_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount: number
          artist_id: string
          created_at: string
          currency: string | null
          id: string
          net_amount: number
          payment_method: string | null
          payment_reference: string | null
          processed_at: string | null
          processing_fee: number | null
          status: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          artist_id: string
          created_at?: string
          currency?: string | null
          id?: string
          net_amount: number
          payment_method?: string | null
          payment_reference?: string | null
          processed_at?: string | null
          processing_fee?: number | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          artist_id?: string
          created_at?: string
          currency?: string | null
          id?: string
          net_amount?: number
          payment_method?: string | null
          payment_reference?: string | null
          processed_at?: string | null
          processing_fee?: number | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "public_artist_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          category: string
          created_at: string | null
          description: string | null
          id: string
          key: string
          updated_at: string | null
          value: Json
        }
        Insert: {
          category: string
          created_at?: string | null
          description?: string | null
          id?: string
          key: string
          updated_at?: string | null
          value: Json
        }
        Update: {
          category?: string
          created_at?: string | null
          description?: string | null
          id?: string
          key?: string
          updated_at?: string | null
          value?: Json
        }
        Relationships: []
      }
      product_design_selections: {
        Row: {
          admin_feedback: string | null
          artist_id: string
          created_at: string | null
          design_id: string
          id: string
          product_details: Json | null
          product_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          admin_feedback?: string | null
          artist_id: string
          created_at?: string | null
          design_id: string
          id?: string
          product_details?: Json | null
          product_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          admin_feedback?: string | null
          artist_id?: string
          created_at?: string | null
          design_id?: string
          id?: string
          product_details?: Json | null
          product_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_design_selections_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_design_selections_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "public_artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_design_selections_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_design_selections_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          created_at: string
          id: string
          product_id: string
          sort_order: number
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          sort_order?: number
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          artist_id: string | null
          category_id: string | null
          created_at: string
          currency: string
          description: string | null
          design_id: string | null
          drop_alerted_at: string | null
          drop_at: string | null
          featured: boolean | null
          id: string
          main_image_url: string | null
          price_cents: number
          published_at: string | null
          sku: string | null
          slug: string
          status: string
          stock: number
          tags: string[] | null
          title: string
          updated_at: string
          variants: Json | null
        }
        Insert: {
          artist_id?: string | null
          category_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          design_id?: string | null
          drop_alerted_at?: string | null
          drop_at?: string | null
          featured?: boolean | null
          id?: string
          main_image_url?: string | null
          price_cents: number
          published_at?: string | null
          sku?: string | null
          slug: string
          status?: string
          stock?: number
          tags?: string[] | null
          title: string
          updated_at?: string
          variants?: Json | null
        }
        Update: {
          artist_id?: string | null
          category_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          design_id?: string | null
          drop_alerted_at?: string | null
          drop_at?: string | null
          featured?: boolean | null
          id?: string
          main_image_url?: string | null
          price_cents?: number
          published_at?: string | null
          sku?: string | null
          slug?: string
          status?: string
          stock?: number
          tags?: string[] | null
          title?: string
          updated_at?: string
          variants?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "products_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "public_artist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          notification_settings: Json | null
          phone: string | null
          social_links: Json | null
          updated_at: string
          website_url: string | null
        }
        Insert: {
          account_status?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          first_name?: string | null
          id: string
          last_name?: string | null
          notification_settings?: Json | null
          phone?: string | null
          social_links?: Json | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          account_status?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          notification_settings?: Json | null
          phone?: string | null
          social_links?: Json | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          helpful_count: number | null
          id: string
          order_id: string | null
          product_id: string
          rating: number
          title: string | null
          updated_at: string
          user_id: string
          verified_purchase: boolean | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          helpful_count?: number | null
          id?: string
          order_id?: string | null
          product_id: string
          rating: number
          title?: string | null
          updated_at?: string
          user_id: string
          verified_purchase?: boolean | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          helpful_count?: number | null
          id?: string
          order_id?: string | null
          product_id?: string
          rating?: number
          title?: string | null
          updated_at?: string
          user_id?: string
          verified_purchase?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          rejection_reason: string | null
          requested_role: Database["public"]["Enums"]["app_role"] | null
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["role_status"] | null
          user_id: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          rejection_reason?: string | null
          requested_role?: Database["public"]["Enums"]["app_role"] | null
          role: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["role_status"] | null
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          rejection_reason?: string | null
          requested_role?: Database["public"]["Enums"]["app_role"] | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["role_status"] | null
          user_id?: string
        }
        Relationships: []
      }
      wishlist_alerts: {
        Row: {
          created_at: string
          id: string
          kind: string
          old_price_cents: number | null
          product_id: string
          sent_at: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          old_price_cents?: number | null
          product_id: string
          sent_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          old_price_cents?: number | null
          product_id?: string
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlists: {
        Row: {
          created_at: string
          id: string
          product_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_artist_profiles: {
        Row: {
          artist_name: string | null
          artist_slug: string | null
          avatar_url: string | null
          average_rating: number | null
          bio: string | null
          brand_colors: Json | null
          created_at: string | null
          display_name: string | null
          follower_count: number | null
          id: string | null
          product_count: number | null
          review_count: number | null
          social_links: Json | null
          total_sales: number | null
          website_url: string | null
        }
        Relationships: []
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          display_name: string | null
          id: string | null
          social_links: Json | null
          website_url: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          display_name?: string | null
          id?: string | null
          social_links?: Json | null
          website_url?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          display_name?: string | null
          id?: string | null
          social_links?: Json | null
          website_url?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      advance_orders: { Args: never; Returns: undefined }
      approve_role_request: {
        Args: {
          _admin_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: Json
      }
      artist_orders: { Args: never; Returns: Json }
      calculate_product_rating: {
        Args: { product_uuid: string }
        Returns: {
          average_rating: number
          total_reviews: number
        }[]
      }
      can_manage_user_roles: { Args: { _user_id?: string }; Returns: boolean }
      can_self_assign_initial_role: {
        Args: { _user_id?: string }
        Returns: boolean
      }
      can_user_review_product: {
        Args: { product_uuid: string; user_uuid: string }
        Returns: boolean
      }
      decrement_stock_for_order: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      generate_product_slug: { Args: { title: string }; Returns: string }
      get_admin_payouts: { Args: never; Returns: Json }
      get_order_details: {
        Args: { p_order_id: string; p_token?: string }
        Returns: Json
      }
      get_primary_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_user_pending_roles: {
        Args: { _user_id: string }
        Returns: {
          requested_at: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: never; Returns: boolean }
      is_artist: { Args: never; Returns: boolean }
      is_designer: { Args: never; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      process_artist_payout: {
        Args: { p_payout_id: string; p_reference?: string; p_status: string }
        Returns: Json
      }
      redeem_coupon: { Args: { p_code: string }; Returns: boolean }
      reject_role_request: {
        Args: {
          _admin_id: string
          _reason?: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: Json
      }
      repair_missing_artist_profiles: { Args: never; Returns: Json }
      repair_missing_designer_roles: { Args: never; Returns: Json }
      request_artist_payout: {
        Args: { p_amount: number; p_payment_method: string }
        Returns: Database["public"]["Tables"]["payouts"]["Row"]
      }
      request_return: {
        Args: { p_order_id: string; p_reason: string; p_token: string }
        Returns: string
      }
      setup_user_profile: {
        Args: {
          _display_name?: string
          _user_type?: Database["public"]["Enums"]["app_role"]
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "artist" | "user" | "designer"
      role_status: "active" | "pending" | "rejected"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "artist", "user", "designer"],
      role_status: ["active", "pending", "rejected"],
    },
  },
} as const
