/**
 * Vendor detail screen — modern Glovo/Chowdeck-inspired layout with
 * hero image, overlapping logo, store stats card, promo carousel, category pills,
 * and clean product rows with quantity controls & product details modal.
 *
 * Visual hierarchy and polish inspired by reference design:
 * - Top hero banner with floating back, favorite, search & "Group checkout" pill
 * - Overlapping circular vendor logo badge
 * - Bold vendor title with verified badge & closing hours
 * - 3-column stats card (Delivery Fee, Preparation time, Ratings)
 * - Promo banners carousel (FUDS Pass / Combos)
 * - Category navigation pills with soft mint active state
 * - Clean product rows with image on right, mint "Add +" or solid green "+/-" controls
 * - Backdrop-dismissible product details popup modal
 * - Floating bottom cart bar
 */

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from 'expo-router/react-navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FudsButton } from '@/components/ui/fuds-button';
import { QtyButton } from '@/components/ui/qty-button';
import { VendorScreenSkeleton } from '@/components/ui/skeleton';
import {
  FudsColors,
  FudsImages,
  FudsRadius,
  FudsShadow,
  Spacing,
} from '@/constants/theme';
import { useCart } from '@/context/cart';
import {
  browseApi,
  isVendorOpen,
  type CartItemRead,
  type Product,
  type VendorWithProducts,
} from '@/lib/api';
import { safeGoBack } from '@/lib/navigation';

function formatCategory(category: string | null): string {
  if (!category) return 'Menu';
  return category
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatHours(time: string | null | undefined): string {
  if (!time) return '';
  return time.slice(0, 5);
}

export default function VendorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vendorId = Number(id);
  const insets = useSafeAreaInsets();

  const { cart, refreshCart, addItem: ctxAddItem, updateItem: ctxUpdateItem, getQty } = useCart();
  const [vendor, setVendor] = useState<VendorWithProducts | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [cartBusy, setCartBusy] = useState<Record<number, boolean>>({});
  const [isFavorite, setIsFavorite] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [groupModalOpen, setGroupModalOpen] = useState(false);

  // Product details modal
  const [pickedProduct, setPickedProduct] = useState<Product | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const modalBackdropOpacity = useRef(new Animated.Value(0)).current;
  const modalSheetY = useRef(new Animated.Value(80)).current;

  // Anti-tap propagation and rapid-tap optimistic queue
  const lastQtyPressRef = useRef<number>(0);
  const pendingQtyRef = useRef<Record<number, number>>({});

  // Sync pendingQtyRef whenever authoritative cart updates
  useEffect(() => {
    if (!cart?.items) return;
    const nextMap: Record<number, number> = {};
    for (const item of cart.items) {
      if (item.product_id != null) {
        nextMap[item.product_id] = item.quantity;
      }
    }
    pendingQtyRef.current = nextMap;
  }, [cart]);

  useFocusEffect(
    useCallback(() => {
      refreshCart();
    }, [refreshCart])
  );

  useEffect(() => {
    if (!vendorId) return;
    (async () => {
      setLoading(true);
      try {
        const [vendorData] = await Promise.all([
          browseApi.getVendor(vendorId),
          refreshCart(),
        ]);
        setVendor(vendorData);
        setProducts(vendorData.products ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load vendor');
      } finally {
        setLoading(false);
      }
    })();
  }, [vendorId, refreshCart]);

  // Derived category list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['all', ...Array.from(set)];
  }, [products]);

  // Filtered products list
  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'all') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  const handleAddToCart = async (productId: number) => {
    lastQtyPressRef.current = Date.now();
    if (!vendor) return;
    const product = products.find((p) => p.id === productId);
    const currentQty = pendingQtyRef.current[productId] ?? getQty(productId);
    const nextQty = currentQty + 1;
    pendingQtyRef.current[productId] = nextQty;

    setCartBusy((b) => ({ ...b, [productId]: true }));
    setAddingId(productId);
    setError(null);
    try {
      const cartItem = cart?.items?.find((i) => i.product_id === productId);
      if (cartItem || currentQty > 0) {
        const itemToUpdate = cartItem ?? ({
          product_id: productId,
          vendor_id: vendor.id,
          name: product?.name ?? '',
          price: Number(product?.price ?? 0),
          quantity: currentQty,
          subtotal: Number(product?.price ?? 0) * currentQty,
          image_url: product?.image_url ?? null,
        } as CartItemRead);
        await ctxUpdateItem(itemToUpdate, nextQty);
      } else {
        await ctxAddItem({
          product_id: productId,
          vendor_id: vendor.id,
          quantity: 1,
          price: product?.price,
          vendor_name: vendor.business_name,
          name: product?.name,
          image_url: product?.image_url ?? null,
        });
      }
    } catch (err) {
      delete pendingQtyRef.current[productId];
      setError(err instanceof Error ? err.message : 'Could not add item');
    } finally {
      setAddingId(null);
      setCartBusy((b) => ({ ...b, [productId]: false }));
    }
  };

  const handleRemoveFromCart = async (productId: number) => {
    lastQtyPressRef.current = Date.now();
    const currentQty = pendingQtyRef.current[productId] ?? getQty(productId);
    if (currentQty <= 0) return;
    const nextQty = Math.max(0, currentQty - 1);
    pendingQtyRef.current[productId] = nextQty;

    setCartBusy((b) => ({ ...b, [productId]: true }));
    setError(null);
    try {
      const cartItem = cart?.items?.find((i) => i.product_id === productId);
      const product = products.find((p) => p.id === productId);
      const itemToUpdate = cartItem ?? ({
        product_id: productId,
        vendor_id: vendor?.id ?? null,
        name: product?.name ?? '',
        price: Number(product?.price ?? 0),
        quantity: currentQty,
        subtotal: Number(product?.price ?? 0) * currentQty,
        image_url: product?.image_url ?? null,
      } as CartItemRead);
      await ctxUpdateItem(itemToUpdate, nextQty);
    } catch (err) {
      delete pendingQtyRef.current[productId];
      setError(err instanceof Error ? err.message : 'Could not update cart');
    } finally {
      setCartBusy((b) => ({ ...b, [productId]: false }));
    }
  };

  const handleCardPress = (product: Product) => {
    // Prevent card click from opening popup if a quantity button was just pressed
    if (Date.now() - lastQtyPressRef.current < 450) {
      return;
    }
    openProductModal(product);
  };

  const openProductModal = (product: Product) => {
    setPickedProduct(product);
    const inCartQty = getQty(product.id);
    setModalQty(inCartQty > 0 ? inCartQty : 1);
  };

  const closeProductModal = useCallback(() => {
    Animated.parallel([
      Animated.timing(modalBackdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(modalSheetY, {
        toValue: 80,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setPickedProduct(null);
    });
  }, [modalBackdropOpacity, modalSheetY]);

  useEffect(() => {
    if (!pickedProduct) return;
    modalBackdropOpacity.setValue(0);
    modalSheetY.setValue(80);
    Animated.parallel([
      Animated.timing(modalBackdropOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(modalSheetY, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [modalBackdropOpacity, modalSheetY, pickedProduct]);

  const handleModalAddToCart = async () => {
    if (!pickedProduct || !vendor) return;
    setAddingId(pickedProduct.id);
    try {
      const cartItem = cart?.items?.find((i) => i.product_id === pickedProduct.id);
      if (cartItem) {
        await ctxUpdateItem(cartItem, modalQty);
      } else {
        await ctxAddItem({
          product_id: pickedProduct.id,
          vendor_id: vendor.id,
          quantity: modalQty,
          price: pickedProduct.price,
          vendor_name: vendor.business_name,
          name: pickedProduct.name,
          image_url: pickedProduct.image_url ?? null,
        });
      }
      closeProductModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add to cart');
    } finally {
      setAddingId(null);
    }
  };

  const handleShare = async () => {
    if (!vendor) return;
    try {
      await Share.share({
        message: `Order delicious meals from ${vendor.business_name} on FUDS!`,
      });
    } catch {
      // ignore
    }
  };

  const heroUri = useMemo(() => {
    if (vendor?.business_logo) return vendor.business_logo;
    if (vendor?.category === 'grocery_store' || vendor?.category === 'supermarket') {
      return FudsImages.groceries;
    }
    return FudsImages.jollof;
  }, [vendor]);

  const cartItemCount = cart?.item_count ?? 0;
  const cartVendorCount = useMemo(() => {
    if (!cart?.items?.length) return 0;
    return new Set(cart.items.map((i) => i.vendor_id)).size;
  }, [cart]);

  if (loading) {
    return (
      <View style={styles.container}>
        <VendorScreenSkeleton />
      </View>
    );
  }

  const open = vendor ? isVendorOpen(vendor) : false;
  const cartBarVisible = cartItemCount > 0;

  return (
    <View style={styles.container}>
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => String(item.id)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: cartBarVisible ? 120 + insets.bottom : 40 + insets.bottom,
        }}
        ListHeaderComponent={
          <>
            {/* Hero Image & Top Action Buttons */}
            <View style={styles.hero}>
              <Image source={{ uri: heroUri }} style={styles.heroImage} />
              <View style={styles.heroOverlay} />

              <SafeAreaView edges={['top']} style={styles.heroNav}>
                <TouchableOpacity
                  style={styles.navBtn}
                  onPress={() => safeGoBack('/(app)/(tabs)/')}
                  activeOpacity={0.88}
                >
                  <Ionicons name="arrow-back" size={20} color="#111827" />
                </TouchableOpacity>

                <View style={styles.heroNavRight}>
                  <TouchableOpacity
                    style={styles.navBtn}
                    onPress={() => setIsFavorite((f) => !f)}
                    activeOpacity={0.88}
                  >
                    <Ionicons
                      name={isFavorite ? 'heart' : 'heart-outline'}
                      size={20}
                      color={isFavorite ? FudsColors.destructive : '#111827'}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.navPillBtn}
                    onPress={() => setGroupModalOpen(true)}
                    activeOpacity={0.88}
                  >
                    <Text style={styles.navPillText}>Group checkout</Text>
                  </TouchableOpacity>
                </View>
              </SafeAreaView>
            </View>

            {/* Vendor Presentation Body */}
            <View style={styles.vendorSheet}>
              <View style={styles.avatarWrap}>
                <View style={styles.avatarShell}>
                  <Image
                    source={{ uri: vendor?.business_logo || heroUri }}
                    style={styles.avatarImage}
                  />
                </View>
                <View style={styles.verifiedTick}>
                  <Ionicons name="checkmark" size={12} color="#fff" />
                </View>
              </View>

              <Text style={styles.vendorName}>{vendor?.business_name ?? 'Vendor'}</Text>

              <View style={styles.statusRow}>
                <TouchableOpacity
                  style={styles.hoursRow}
                  activeOpacity={0.8}
                  onPress={() => {
                    // Optional info alert
                  }}
                >
                  <Text style={[styles.hoursText, { color: open ? '#374151' : FudsColors.mutedForeground }]}>
                    {open
                      ? `Open till ${formatHours(vendor?.closing_time) || '21:00'}`
                      : 'Closed'}
                  </Text>
                  <Ionicons name="chevron-forward" size={13} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <View style={styles.metaChips}>
                <View style={[styles.metaChip, styles.metaChipMint]}>
                  <Ionicons name="bicycle" size={14} color={FudsColors.primary} />
                  <Text style={styles.metaChipText}>From ₦550</Text>
                </View>
                <View style={[styles.metaChip, styles.metaChipCream]}>
                  <Ionicons name="hourglass-outline" size={14} color="#C27803" />
                  <Text style={styles.metaChipText}>Ready in 20–30 min</Text>
                </View>
                <View style={[styles.metaChip, styles.metaChipGold]}>
                  <Ionicons name="star" size={14} color="#F59E0B" />
                  <Text style={styles.metaChipText}>Loved · 4.4</Text>
                </View>
              </View>

              {/* Promo Banners Carousel */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promoScroll}
              >
                <TouchableOpacity
                  style={styles.promoCardPurple}
                  activeOpacity={0.88}
                  onPress={handleShare}
                >
                  <View style={styles.promoIconPurple}>
                    <Ionicons name="sparkles" size={14} color="#6366F1" />
                  </View>
                  <Text style={styles.promoTextPurple} numberOfLines={2}>
                    Free delivery days with FUDS Pass — skip extra fees.
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#6366F1" />
                  {/* Subtle decorative circle */}
                  <View style={styles.purpleCloudDeco} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.promoCardGold}
                  activeOpacity={0.88}
                  onPress={() => setSelectedCategory('all')}
                >
                  <View style={styles.promoIconGold}>
                    <Ionicons name="gift" size={14} color="#D97706" />
                  </View>
                  <Text style={styles.promoTextGold} numberOfLines={2}>
                    Special discount applied to vendor popular combos!
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#D97706" />
                </TouchableOpacity>
              </ScrollView>

              {/* Category Filter Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryScroll}
              >
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.categoryPill, isActive && styles.categoryPillActive]}
                      onPress={() => setSelectedCategory(cat)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.categoryPillText,
                          isActive && styles.categoryPillTextActive,
                        ]}
                      >
                        {cat === 'all' ? 'All' : formatCategory(cat)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Menu Section Header */}
              <View style={styles.menuHeader}>
                <Text style={styles.menuTitle}>Menu</Text>
                <Text style={styles.menuCount}>
                  {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
                </Text>
              </View>

              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={14} color={FudsColors.destructive} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
            </View>
          </>
        }
        renderItem={({ item, index }) => {
          const qty = getQty(item.id);
          const busy = cartBusy[item.id] ?? false;

          return (
            <TouchableOpacity
              style={styles.productRow}
              activeOpacity={0.88}
              onPress={() => handleCardPress(item)}
            >
              {/* Product Info (Left Column) */}
              <View style={styles.productCopy}>
                <Text style={styles.productName} numberOfLines={2}>
                  {item.name}
                </Text>

                <Text style={styles.productDesc} numberOfLines={2}>
                  {item.category
                    ? `${formatCategory(item.category)} · Freshly prepared`
                    : 'Freshly prepared with authentic seasoning.'}
                </Text>

                <View style={styles.priceRow}>
                  {/* {index < 2 ? (
                    <Text style={styles.originalPrice}>
                      From ₦{Math.round(Number(item.price) * 1.3).toLocaleString()}
                    </Text>
                  ) : null} */}
                  <Text style={styles.productPrice}>
                    ₦{Number(item.price).toLocaleString()}
                  </Text>
                </View>
              </View>

              {/* Product Image & Quantity Controls (Right Column) */}
              <View style={styles.productRightCol}>
                <View style={styles.productImageWrap}>
                  <Image
                    source={{ uri: item.image_url || heroUri }}
                    style={styles.productImage}
                  />
                  {/* Yellow promo gift badge for popular items */}
                  {index < 2 ? (
                    <View style={styles.giftBadge}>
                      <Ionicons name="gift" size={11} color="#D97706" />
                    </View>
                  ) : null}
                </View>

                {/* Quantity Controls / Add Button */}
                <View style={styles.btnRow}>
                  {qty > 0 ? (
                    <View style={styles.qtyControls}>
                      <QtyButton
                        variant="remove"
                        size={28}
                        radius={8}
                        iconSize={15}
                        tintColor="#fff"
                        hitSlop={8}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          lastQtyPressRef.current = Date.now();
                          handleRemoveFromCart(item.id);
                        }}
                        disabled={busy}
                      />
                      <Text style={styles.qtyText}>{qty}</Text>
                      <QtyButton
                        variant="add"
                        size={28}
                        radius={8}
                        iconSize={15}
                        tintColor="#fff"
                        hitSlop={8}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          lastQtyPressRef.current = Date.now();
                          handleAddToCart(item.id);
                        }}
                        disabled={busy}
                      />
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.addBtnMint}
                      activeOpacity={0.82}
                      onPress={(e) => {
                        e?.stopPropagation?.();
                        lastQtyPressRef.current = Date.now();
                        handleAddToCart(item.id);
                      }}
                      disabled={addingId === item.id || busy}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      {addingId === item.id ? (
                        <ActivityIndicator size="small" color={FudsColors.primary} />
                      ) : (
                        <Text style={styles.addBtnMintText}>Add +</Text>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="restaurant-outline" size={32} color={FudsColors.mutedForeground} />
            <Text style={styles.emptyTitle}>No menu items found</Text>
            <Text style={styles.emptyText}>Try another category.</Text>
          </View>
        }
      />

      {/* Floating Bottom Cart Bar */}
      {cartBarVisible && (
        <View style={[styles.cartBarWrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TouchableOpacity
            style={styles.cartBar}
            activeOpacity={0.92}
            onPress={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              router.push('/(app)/(tabs)/orders' as any);
            }}
          >
            <View style={styles.cartBarLeft}>
              <View style={styles.cartBarIcon}>
                <Ionicons name="cart" size={18} color="#fff" />
              </View>
              <View>
                <Text style={styles.cartBarTitle}>
                  {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}
                  {cartVendorCount > 1 ? ` across ${cartVendorCount} stores` : ''}
                </Text>
                <Text style={styles.cartBarSub}>
                  ₦{Number(cart?.total ?? 0).toLocaleString()} total
                </Text>
              </View>
            </View>
            <View style={styles.viewCartBtn}>
              <Text style={styles.viewCartText}>View Cart</Text>
              <Ionicons name="arrow-forward" size={13} color="#fff" />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Product Details Modal (Backdrop dismissible) */}
      <Modal
        visible={!!pickedProduct}
        transparent
        animationType="none"
        onRequestClose={closeProductModal}
      >
        <View style={styles.modalScrim}>
          <Animated.View
            style={[styles.modalBackdrop, { opacity: modalBackdropOpacity }]}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closeProductModal} />
          </Animated.View>

          <Animated.View
            style={[
              styles.modalSheet,
              {
                paddingBottom: Math.max(insets.bottom + 12, 28),
                transform: [{ translateY: modalSheetY }],
              },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.modalSheetTitle}>Product Details</Text>
                <Text style={styles.modalProductName} numberOfLines={2}>
                  {pickedProduct?.name}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={closeProductModal}
                hitSlop={8}
              >
                <Ionicons name="close" size={20} color={FudsColors.foreground} />
              </TouchableOpacity>
            </View>

            {pickedProduct?.image_url || heroUri ? (
              <Image
                source={{ uri: pickedProduct?.image_url || heroUri }}
                style={styles.modalProductImage}
              />
            ) : null}

            <Text style={styles.modalPrice}>
              ₦{pickedProduct ? (Number(pickedProduct.price) * modalQty).toLocaleString() : ''}
            </Text>

            <Text style={styles.modalDesc}>
              {pickedProduct?.category
                ? `${formatCategory(pickedProduct.category)} from ${vendor?.business_name}`
                : `From ${vendor?.business_name}`}
            </Text>

            <View style={styles.modalQtyRow}>
              <TouchableOpacity
                style={styles.modalQtyBtn}
                onPress={() => setModalQty((n) => Math.max(1, n - 1))}
                hitSlop={8}
              >
                <Ionicons name="remove" size={18} color={FudsColors.foreground} />
              </TouchableOpacity>
              <Text style={styles.modalQtyValue}>{modalQty}</Text>
              <TouchableOpacity
                style={styles.modalQtyBtn}
                onPress={() => setModalQty((n) => Math.min(50, n + 1))}
                hitSlop={8}
              >
                <Ionicons name="add" size={18} color={FudsColors.foreground} />
              </TouchableOpacity>
            </View>

            <FudsButton
              label={
                addingId === pickedProduct?.id
                  ? 'Updating…'
                  : pickedProduct && getQty(pickedProduct.id) > 0
                  ? 'Update cart'
                  : 'Add to cart'
              }
              loading={addingId === pickedProduct?.id}
              onPress={handleModalAddToCart}
            />

            <TouchableOpacity onPress={closeProductModal} style={styles.modalCancelBtn}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>

      {/* Group Checkout Modal */}
      <Modal
        visible={groupModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGroupModalOpen(false)}
      >
        <View style={styles.modalScrim}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.4)' }]}
            onPress={() => setGroupModalOpen(false)}
          />
          <View
            style={[
              styles.groupModalCard,
              { paddingBottom: Math.max(insets.bottom + 16, 24) },
            ]}
          >
            <View style={styles.groupModalHeader}>
              <View style={styles.groupIconCircle}>
                <Ionicons name="people" size={24} color={FudsColors.primary} />
              </View>
              <Text style={styles.groupModalTitle}>Group Checkout</Text>
              <Text style={styles.groupModalSub}>
                Order together with friends, family, or coworkers! Share this menu link so everyone
                can choose their meals and combine into one delivery.
              </Text>
            </View>

            <View style={styles.groupModalActions}>
              <FudsButton
                label="Share Menu Link"
                onPress={() => {
                  setGroupModalOpen(false);
                  handleShare();
                }}
              />
              <TouchableOpacity
                style={styles.groupModalCancel}
                onPress={() => setGroupModalOpen(false)}
              >
                <Text style={styles.groupModalCancelText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: FudsColors.background },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: FudsColors.background,
  },
  hero: {
    height: 215,
    backgroundColor: FudsColors.tertiary,
    position: 'relative',
  },
  heroImage: { width: '100%', height: '100%' },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  heroNav: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  heroNavRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    ...FudsShadow.sm,
  },
  navPillBtn: {
    height: 38,
    paddingHorizontal: 15,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    ...FudsShadow.sm,
  },
  navPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#111827',
  },
  vendorSheet: {
    backgroundColor: FudsColors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -22,
    paddingTop: 4,
  },
  avatarWrap: {
    alignSelf: 'center',
    marginTop: -38,
    width: 76,
    height: 76,
  },
  avatarShell: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3.5,
    borderColor: '#ffffff',
    backgroundColor: FudsColors.card,
    overflow: 'hidden',
    ...FudsShadow.md,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  verifiedTick: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: FudsColors.primary,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vendorName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#111827',
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: Spacing.three,
    letterSpacing: -0.3,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  hoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hoursText: {
    fontSize: 13,
    fontWeight: '700',
  },
  metaChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginHorizontal: Spacing.three,
    marginTop: 14,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  metaChipMint: { backgroundColor: 'rgba(29,158,117,0.12)' },
  metaChipCream: { backgroundColor: '#FFF4E0' },
  metaChipGold: { backgroundColor: '#FFF7D6' },
  metaChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: FudsColors.foreground,
  },
  promoScroll: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    gap: 10,
  },
  promoCardPurple: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    width: 260,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.2)',
  },
  purpleCloudDeco: {
    position: 'absolute',
    right: -10,
    bottom: -15,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(99,102,241,0.08)',
  },
  promoIconPurple: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(99,102,241,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTextPurple: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
    lineHeight: 15,
  },
  promoCardGold: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    width: 260,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(217,119,6,0.2)',
  },
  promoIconGold: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(217,119,6,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTextGold: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
    lineHeight: 15,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FudsColors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: FudsColors.border,
    paddingHorizontal: 10,
    height: 40,
    marginHorizontal: Spacing.three,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: FudsColors.foreground,
    marginLeft: 6,
    paddingVertical: 0,
  },
  categoryScroll: {
    paddingHorizontal: Spacing.three,
    paddingBottom: 8,
    gap: 8,
  },
  categoryPill: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  categoryPillActive: {
    backgroundColor: 'rgba(29,158,117,0.12)',
  },
  categoryPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  categoryPillTextActive: {
    color: FudsColors.primary,
    fontWeight: '900',
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    paddingBottom: 4,
  },
  menuTitle: { fontSize: 17, fontWeight: '900', color: '#111827' },
  menuCount: { fontSize: 12, fontWeight: '700', color: '#6B7280' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    padding: Spacing.two,
    backgroundColor: '#FEF2F2',
    borderRadius: FudsRadius.md,
  },
  errorText: { flex: 1, color: FudsColors.destructive, fontSize: 12, fontWeight: '600' },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F2F5',
    backgroundColor: FudsColors.background,
  },
  productCopy: {
    flex: 1,
    paddingRight: 14,
    justifyContent: 'center',
  },
  productName: {
    fontWeight: '800',
    fontSize: 15,
    color: '#111827',
    lineHeight: 20,
  },
  productDesc: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 16,
    marginTop: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 9,
  },
  originalPrice: {
    fontSize: 12,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: '#111827',
  },
  productRightCol: {
    alignItems: 'center',
    width: 98,
  },
  productImageWrap: {
    position: 'relative',
    width: 98,
    height: 76,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: FudsColors.muted,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  giftBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(254, 243, 199, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.25)',
  },
  btnRow: {
    width: '100%',
    marginTop: 6,
    alignItems: 'center',
  },
  addBtnMint: {
    width: '100%',
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(29,158,117,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(29,158,117,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnMintText: {
    color: FudsColors.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  qtyControls: {
    width: '100%',
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: FudsColors.primary,
    borderRadius: 8,
    paddingHorizontal: 3,
    ...FudsShadow.sm,
  },
  qtyText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '900',
    minWidth: 18,
    textAlign: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: Spacing.three,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: FudsColors.foreground,
    marginTop: 10,
  },
  emptyText: {
    fontSize: 12,
    color: FudsColors.mutedForeground,
    marginTop: 4,
    textAlign: 'center',
  },
  cartBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.three,
  },
  cartBar: {
    backgroundColor: FudsColors.tertiary,
    borderRadius: FudsRadius.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...FudsShadow.md,
  },
  cartBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  cartBarIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBarTitle: { color: '#fff', fontSize: 12, fontWeight: '800' },
  cartBarSub: { color: 'rgba(255,255,255,0.8)', fontSize: 10, marginTop: 2 },
  viewCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: FudsColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  viewCartText: { color: '#fff', fontSize: 12, fontWeight: '800' },

  // Modal styles
  modalScrim: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  modalSheet: {
    backgroundColor: FudsColors.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 28,
    ...FudsShadow.md,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalSheetTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: FudsColors.foreground,
  },
  modalProductName: {
    fontSize: 13,
    fontWeight: '700',
    color: FudsColors.mutedForeground,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: FudsColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: FudsColors.border,
  },
  modalProductImage: {
    width: '100%',
    height: 155,
    borderRadius: 14,
    backgroundColor: FudsColors.muted,
    marginBottom: 12,
  },
  modalPrice: {
    fontSize: 18,
    fontWeight: '900',
    color: FudsColors.primary,
    marginBottom: 4,
  },
  modalDesc: {
    fontSize: 12,
    color: FudsColors.mutedForeground,
    lineHeight: 17,
    marginBottom: 16,
  },
  modalQtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    marginBottom: 18,
  },
  modalQtyBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: FudsColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: FudsColors.background,
  },
  modalQtyValue: {
    fontSize: 22,
    fontWeight: '900',
    color: FudsColors.foreground,
    minWidth: 28,
    textAlign: 'center',
  },
  modalCancelBtn: {
    alignItems: 'center',
    marginTop: 12,
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: FudsColors.mutedForeground,
  },

  // Group modal styles
  groupModalCard: {
    backgroundColor: FudsColors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    ...FudsShadow.md,
  },
  groupModalHeader: {
    alignItems: 'center',
    marginBottom: 18,
  },
  groupIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(29,158,117,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  groupModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: FudsColors.foreground,
    marginBottom: 8,
  },
  groupModalSub: {
    fontSize: 13,
    color: FudsColors.mutedForeground,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 12,
  },
  groupModalActions: {
    gap: 10,
  },
  groupModalCancel: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  groupModalCancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: FudsColors.mutedForeground,
  },
});
