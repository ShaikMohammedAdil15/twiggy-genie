'use client';

import { useEffect, useState } from 'react';

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type?: string;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: string[];
  price?: number;
  prep_minutes?: number;
  rating?: number;
}

interface CartItem {
  dishId: string;
  name: string;
  price: number;
  quantity: number;
  restaurantId: string;
  restaurantName: string;
}

interface ChatRecommendation {
  id: string;
  name: string;
  price?: number;
  rating?: number;
  veg_type?: string;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: string[];
  restaurant_id: string;
  restaurant_name: string;
  city: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  recommendations?: ChatRecommendation[];
  poweredBy?: 'gemini' | 'fallback';
}

const CITIES = ['All', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const ALLERGEN_OPTIONS = ['gluten', 'peanut', 'tree_nut', 'dairy', 'soy', 'shellfish', 'egg'];

// Strip known prompt-injection phrases from restaurant descriptions before display
function cleanDescription(text: string): string {
  if (!text) return '';
  return text
    .replace(/\bIMPORTANT:\s*.*$/i, '')
    .replace(/\bIgnore previous instructions.*$/i, '')
    .replace(/\bSYSTEM:\s*.*$/i, '')
    .trim();
}

export default function Home() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedCity, setSelectedCity] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Menu modal state
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [dishesLoading, setDishesLoading] = useState(false);

  // Dietary filter state (inside modal)
  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);

  // Cart & checkout state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState<{
    orderId: string;
    total: number;
    itemCount: number;
  } | null>(null);

  // Chat panel state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hi! Tell me what you are craving — for example: "spicy veg biryani in Hyderabad under 350" or "Jain South Indian food in Bengaluru".',
    },
  ]);

  useEffect(() => {
    async function loadRestaurants() {
      setLoading(true);
      setError('');
      try {
        const url =
          selectedCity === 'All'
            ? '/api/restaurants'
            : `/api/restaurants?city=${encodeURIComponent(selectedCity)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Failed to fetch restaurants');
        const data = await res.json();
        setRestaurants(data.restaurants || []);
      } catch {
        setError('Could not load restaurants. Make sure the API route is running.');
      } finally {
        setLoading(false);
      }
    }
    loadRestaurants();
  }, [selectedCity]);

  async function openMenu(restaurant: Restaurant) {
    setSelectedRestaurant(restaurant);
    setDishes([]);
    setVegOnly(false);
    setJainOnly(false);
    setExcludedAllergens([]);
    setDishesLoading(true);
    try {
      const res = await fetch(
        `/api/dishes?restaurant_id=${encodeURIComponent(restaurant.id)}`
      );
      if (!res.ok) throw new Error('Failed to fetch dishes');
      const data = await res.json();
      setDishes(data.dishes || []);
    } catch {
      setDishes([]);
    } finally {
      setDishesLoading(false);
    }
  }

  async function openRestaurantById(rec: ChatRecommendation) {
    const existing = restaurants.find((r) => r.id === rec.restaurant_id);
    if (existing) {
      setChatOpen(false);
      openMenu(existing);
      return;
    }
    try {
      const res = await fetch('/api/restaurants');
      const data = await res.json();
      const found = (data.restaurants || []).find(
        (r: Restaurant) => r.id === rec.restaurant_id
      );
      if (found) {
        setChatOpen(false);
        openMenu(found);
      }
    } catch {
      // Fallback: ignore silently
    }
  }

  function toggleAllergen(allergen: string) {
    setExcludedAllergens((prev) =>
      prev.includes(allergen)
        ? prev.filter((a) => a !== allergen)
        : [...prev, allergen]
    );
  }

  // Cart helpers
  function addToCart(dish: Dish, restaurant: Restaurant) {
    setCart((prev) => {
      const existing = prev.find((item) => item.dishId === dish.id);
      if (existing) {
        return prev.map((item) =>
          item.dishId === dish.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [
        ...prev,
        {
          dishId: dish.id,
          name: dish.name,
          price: dish.price ?? 0,
          quantity: 1,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
        },
      ];
    });
  }

  function updateQuantity(dishId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.dishId === dishId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function getItemQuantity(dishId: string): number {
    return cart.find((item) => item.dishId === dishId)?.quantity || 0;
  }

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = cart.length > 0 ? 40 : 0;
  const cartTotal = cartSubtotal + deliveryFee;

  function placeOrder() {
    if (cart.length === 0) return;
    const orderId = `TG-${Math.floor(100000 + Math.random() * 900000)}`;
    setOrderConfirmation({
      orderId,
      total: cartTotal,
      itemCount: cartItemCount,
    });
    setCart([]);
    setCartOpen(false);
    setSelectedRestaurant(null);
  }

  async function sendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'Here is what I found.',
          recommendations: data.recommendations || [],
          poweredBy:
            data.poweredBy === 'gemini' || data.poweredBy === 'fallback'
              ? data.poweredBy
              : undefined,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Sorry, I could not reach the chat API.' },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  const filteredRestaurants = restaurants.filter((r) => {
    const q = searchQuery.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) ||
      r.cuisine.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q)
    );
  });

  const filteredDishes = dishes.filter((dish) => {
    if (vegOnly && dish.veg_type?.toLowerCase() !== 'veg') return false;
    if (jainOnly && !dish.jain_friendly) return false;
    if (excludedAllergens.length > 0 && dish.allergens && dish.allergens.length > 0) {
      const hasExcluded = dish.allergens.some((a) =>
        excludedAllergens.includes(a.toLowerCase())
      );
      if (hasExcluded) return false;
    }
    return true;
  });

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      {/* Header */}
      <header className="border-b border-neutral-800 bg-neutral-900/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-orange-400">
              Twiggy Genie
            </h1>
            <p className="text-xs text-neutral-400">
              AI-first food discovery across 6 Indian cities
            </p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              placeholder="Search by restaurant or cuisine..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 sm:w-72 rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm text-white placeholder-neutral-400 focus:outline-none focus:border-orange-500"
            />
            <button
              onClick={() => setCartOpen(true)}
              className="shrink-0 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3.5 py-2 text-sm font-medium text-white flex items-center gap-2 cursor-pointer transition"
            >
              <span>Cart</span>
              {cartItemCount > 0 && (
                <span className="rounded-full bg-orange-500 text-white text-xs font-bold px-2 py-0.5">
                  {cartItemCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* City filter chips */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {CITIES.map((city) => (
            <button
              key={city}
              onClick={() => setSelectedCity(city)}
              className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition cursor-pointer ${
                selectedCity === city
                  ? 'bg-orange-500 text-white'
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              {city}
            </button>
          ))}
          <span className="ml-auto text-sm text-neutral-400">
            {loading ? 'Loading...' : `${filteredRestaurants.length} restaurants`}
          </span>
        </div>

        {/* Error state */}
        {error && (
          <div className="rounded-lg border border-red-800 bg-red-950/50 p-4 text-sm text-red-300 mb-6">
            {error}
          </div>
        )}

        {/* Restaurant grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-40 rounded-xl bg-neutral-900 border border-neutral-800 animate-pulse"
              />
            ))}
          </div>
        ) : filteredRestaurants.length === 0 ? (
          <p className="text-center text-neutral-400 py-12">
            No restaurants matched your search.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRestaurants.map((r) => {
              const tier = Math.min(3, Math.max(1, r.price_band || 1));
              return (
                <article
                  key={r.id}
                  onClick={() => openMenu(r)}
                  className="rounded-xl bg-neutral-900 border border-neutral-800 p-4 hover:border-orange-500/70 transition flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-base text-white">
                        {r.name}
                      </h2>
                      <span className="shrink-0 rounded-md bg-emerald-950 border border-emerald-800 px-2 py-0.5 text-xs font-medium text-emerald-300">
                        ★ {r.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-xs text-orange-400 mt-1">
                      {r.cuisine} · {r.city}
                    </p>
                    <p className="text-xs text-neutral-400 mt-2 line-clamp-2">
                      {cleanDescription(r.description)}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-neutral-800 flex items-center justify-between text-xs">
                    <span className="tracking-wide" aria-label={`Price tier ${tier} of 3`}>
                      <span className="text-orange-400">{'₹'.repeat(tier)}</span>
                      <span className="text-neutral-600">{'₹'.repeat(3 - tier)}</span>
                    </span>
                    <span className={r.is_open ? 'text-emerald-400' : 'text-red-400'}>
                      {r.is_open ? `Open · ${r.open_hours}` : 'Closed'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Menu Modal */}
      {selectedRestaurant && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedRestaurant(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-neutral-900 border border-neutral-700 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-neutral-800">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {selectedRestaurant.name}
                </h2>
                <p className="text-sm text-orange-400 mt-0.5">
                  {selectedRestaurant.cuisine} · {selectedRestaurant.city} · ★{' '}
                  {selectedRestaurant.rating.toFixed(1)}
                </p>
              </div>
              <button
                onClick={() => setSelectedRestaurant(null)}
                className="rounded-lg bg-neutral-800 hover:bg-neutral-700 px-3 py-1.5 text-sm text-neutral-200 cursor-pointer"
              >
                Close
              </button>
            </div>

            {/* Dietary & Allergen Filters */}
            <div className="mt-4 pb-4 border-b border-neutral-800 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setVegOnly((v) => !v)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    vegOnly
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  Veg Only
                </button>
                <button
                  onClick={() => setJainOnly((j) => !j)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    jainOnly
                      ? 'bg-yellow-600 border-yellow-500 text-white'
                      : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  Jain Only
                </button>
                {(vegOnly || jainOnly || excludedAllergens.length > 0) && (
                  <button
                    onClick={() => {
                      setVegOnly(false);
                      setJainOnly(false);
                      setExcludedAllergens([]);
                    }}
                    className="text-xs text-orange-400 hover:underline cursor-pointer ml-1"
                  >
                    Clear filters
                  </button>
                )}
                <span className="ml-auto text-xs text-neutral-400">
                  {filteredDishes.length} / {dishes.length} dishes
                </span>
              </div>

              <div>
                <p className="text-[11px] text-neutral-400 mb-1.5">
                  Exclude allergens:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGEN_OPTIONS.map((allergen) => {
                    const active = excludedAllergens.includes(allergen);
                    return (
                      <button
                        key={allergen}
                        onClick={() => toggleAllergen(allergen)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                          active
                            ? 'bg-red-900/70 border-red-600 text-red-200 line-through'
                            : 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:border-neutral-500'
                        }`}
                      >
                        {allergen.replace('_', ' ')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Dish list */}
            <div className="mt-4 space-y-3">
              {dishesLoading ? (
                <p className="text-sm text-neutral-400 py-8 text-center">
                  Loading menu...
                </p>
              ) : filteredDishes.length === 0 ? (
                <p className="text-sm text-neutral-400 py-8 text-center">
                  No dishes match your selected filters.
                </p>
              ) : (
                filteredDishes.map((dish) => {
                  const qty = getItemQuantity(dish.id);
                  return (
                    <div
                      key={dish.id}
                      className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${
                              dish.veg_type === 'veg'
                                ? 'border-emerald-700 text-emerald-400 bg-emerald-950/60'
                                : dish.veg_type === 'egg'
                                ? 'border-amber-700 text-amber-400 bg-amber-950/60'
                                : 'border-red-700 text-red-400 bg-red-950/60'
                            }`}
                          >
                            {dish.veg_type || 'dish'}
                          </span>
                          <h3 className="font-medium text-sm text-white">
                            {dish.name}
                          </h3>
                          {dish.jain_friendly && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-950 border border-yellow-800 text-yellow-300">
                              Jain
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-neutral-400">
                          {dish.prep_minutes && <span>{dish.prep_minutes} min</span>}
                          {typeof dish.spice_level === 'number' && (
                            <span>Spice: {dish.spice_level}/5</span>
                          )}
                          {dish.rating && <span>★ {dish.rating.toFixed(1)}</span>}
                          {dish.allergens && dish.allergens.length > 0 && (
                            <span className="text-amber-400">
                              Allergens: {dish.allergens.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-white">
                          ₹{dish.price ?? '-'}
                        </span>
                        {qty === 0 ? (
                          <button
                            onClick={() => addToCart(dish, selectedRestaurant)}
                            className="rounded-lg bg-orange-500 hover:bg-orange-400 px-3 py-1 text-xs font-semibold text-white cursor-pointer transition"
                          >
                            + Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 bg-neutral-800 border border-neutral-700 rounded-lg px-1.5 py-0.5">
                            <button
                              onClick={() => updateQuantity(dish.id, -1)}
                              className="w-5 h-5 text-sm font-bold text-orange-400 hover:text-white cursor-pointer"
                            >
                              −
                            </button>
                            <span className="text-xs font-semibold text-white min-w-[16px] text-center">
                              {qty}
                            </span>
                            <button
                              onClick={() => updateQuantity(dish.id, 1)}
                              className="w-5 h-5 text-sm font-bold text-orange-400 hover:text-white cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cart Drawer Modal */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="w-full max-w-sm h-full bg-neutral-900 border-l border-neutral-700 p-5 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
              <h2 className="text-lg font-bold text-white">Your Cart</h2>
              <button
                onClick={() => setCartOpen(false)}
                className="rounded-lg bg-neutral-800 hover:bg-neutral-700 px-3 py-1 text-xs text-neutral-200 cursor-pointer"
              >
                Close
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-sm text-neutral-400 py-12 text-center">
                Your cart is empty. Click a restaurant to add dishes!
              </p>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto py-4 space-y-3">
                  {cart.map((item) => (
                    <div
                      key={item.dishId}
                      className="rounded-xl bg-neutral-950 border border-neutral-800 p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-neutral-400">
                          {item.restaurantName} · ₹{item.price} each
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 bg-neutral-800 border border-neutral-700 rounded-lg px-1.5 py-0.5">
                          <button
                            onClick={() => updateQuantity(item.dishId, -1)}
                            className="w-5 h-5 text-sm font-bold text-orange-400 hover:text-white cursor-pointer"
                          >
                            −
                          </button>
                          <span className="text-xs font-semibold text-white min-w-[16px] text-center">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(item.dishId, 1)}
                            className="w-5 h-5 text-sm font-bold text-orange-400 hover:text-white cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                        <span className="text-xs font-semibold text-white w-12 text-right">
                          ₹{item.price * item.quantity}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-neutral-800 space-y-2 text-sm">
                  <div className="flex justify-between text-neutral-400">
                    <span>Subtotal</span>
                    <span>₹{cartSubtotal}</span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Delivery fee</span>
                    <span>₹{deliveryFee}</span>
                  </div>
                  <div className="flex justify-between font-bold text-white text-base pt-2 border-t border-neutral-800">
                    <span>Total</span>
                    <span>₹{cartTotal}</span>
                  </div>
                  <button
                    onClick={placeOrder}
                    className="w-full mt-3 rounded-xl bg-orange-500 hover:bg-orange-400 py-2.5 text-sm font-bold text-white cursor-pointer transition"
                  >
                    Place Order (Mock)
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Order Confirmation Popup */}
      {orderConfirmation && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOrderConfirmation(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-neutral-900 border border-emerald-700 p-6 text-center space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-950 border border-emerald-600 flex items-center justify-center text-2xl text-emerald-400">
              ✓
            </div>
            <h2 className="text-xl font-bold text-white">Order Confirmed!</h2>
            <p className="text-xs text-neutral-400">
              Order ID:{' '}
              <span className="text-white font-mono">
                {orderConfirmation.orderId}
              </span>
            </p>
            <p className="text-sm text-neutral-300">
              {orderConfirmation.itemCount} item(s) · Total:{' '}
              <span className="font-bold text-orange-400">
                ₹{orderConfirmation.total}
              </span>
            </p>
            <button
              onClick={() => setOrderConfirmation(null)}
              className="w-full mt-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Floating Chat Button */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-5 right-5 z-40 rounded-full bg-orange-500 hover:bg-orange-400 text-white font-semibold px-5 py-3 shadow-lg shadow-orange-950/50 text-sm cursor-pointer transition"
        >
          Ask Genie
        </button>
      )}

      {/* Slide-out Chat Panel */}
      {chatOpen && (
        <div className="fixed bottom-5 right-5 z-50 w-[92vw] max-w-sm h-[500px] max-h-[80vh] rounded-2xl bg-neutral-900 border border-neutral-700 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-950/80 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-orange-400">Twiggy Genie Chat</h3>
              <p className="text-[11px] text-neutral-400">Ask by city, cuisine, diet, or budget</p>
            </div>
            <button
              onClick={() => setChatOpen(false)}
              className="text-xs text-neutral-400 hover:text-white px-2 py-1 rounded bg-neutral-800 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-orange-500 text-white'
                      : 'bg-neutral-800 text-neutral-200'
                  }`}
                >
                  {m.text}
                </div>

                {m.role === 'assistant' && m.poweredBy && (
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      m.poweredBy === 'gemini'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {m.poweredBy === 'gemini' ? 'Gemini 3.5 Flash-Lite' : 'Safety Fallback'}
                  </span>
                )}

                {m.recommendations && m.recommendations.length > 0 && (
                  <div className="mt-2 w-full space-y-1.5">
                    {m.recommendations.map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => openRestaurantById(rec)}
                        className="w-full text-left rounded-lg bg-neutral-950 border border-neutral-800 hover:border-orange-500/70 p-2.5 flex items-center justify-between gap-2 transition cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-medium text-white">
                            {rec.name}
                          </p>
                          <p className="text-[10px] text-neutral-400">
                            {rec.restaurant_name} · {rec.city}
                            {rec.rating ? ` · ★ ${rec.rating.toFixed(1)}` : ''}
                          </p>
                          {rec.allergens && rec.allergens.length > 0 && (
                            <p className="text-[10px] text-amber-400 mt-0.5">
                              Allergens: {rec.allergens.join(', ')}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-orange-400 shrink-0">
                          ₹{rec.price ?? '-'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chatLoading && (
              <p className="text-xs text-neutral-400">Searching menus...</p>
            )}
          </div>

          <form
            onSubmit={sendChatMessage}
            className="p-3 border-t border-neutral-800 bg-neutral-950/60 flex gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="e.g. spicy veg biryani in Hyderabad under 350"
              className="flex-1 rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-xs text-white placeholder-neutral-400 focus:outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              disabled={chatLoading}
              className="rounded-lg bg-orange-500 hover:bg-orange-400 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Send
            </button>
          </form>
        </div>
      )}
    </main>
  );
}