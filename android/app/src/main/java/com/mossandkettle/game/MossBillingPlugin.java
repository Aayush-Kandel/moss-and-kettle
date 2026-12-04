package com.mossandkettle.game;

import android.app.Activity;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "MossBilling")
public class MossBillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;
    private String pendingPurchaseProductId;

    @Override
    public void load() {
        billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(
                        PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
                )
                .enableAutoServiceReconnection()
                .build();

        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    acknowledgeExistingPurchases();
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Automatic service reconnection is enabled on BillingClient.Builder
            }
        });
    }

    @Override
    public void handleOnResume() {
        super.handleOnResume();
        if (billingClient != null && billingClient.isReady()) {
            acknowledgeExistingPurchases();
        }
    }

    @Override
    public void handleOnDestroy() {
        super.handleOnDestroy();
        if (billingClient != null) {
            billingClient.endConnection();
        }
    }

    @PluginMethod
    public void queryProducts(PluginCall call) {
        JSArray ids = call.getArray("productIds");
        if (ids == null || ids.length() == 0) {
            JSObject empty = new JSObject();
            empty.put("products", new JSArray());
            call.resolve(empty);
            return;
        }

        List<QueryProductDetailsParams.Product> productList = new ArrayList<>();
        for (int i = 0; i < ids.length(); i++) {
            String pid = ids.optString(i, "");
            if (!pid.isEmpty()) {
                productList.add(
                        QueryProductDetailsParams.Product.newBuilder()
                                .setProductId(pid)
                                .setProductType(BillingClient.ProductType.INAPP)
                                .build()
                );
            }
        }

        if (productList.isEmpty()) {
            JSObject empty = new JSObject();
            empty.put("products", new JSArray());
            call.resolve(empty);
            return;
        }

        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(productList)
                .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, result) -> {
            JSArray out = new JSArray();
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (ProductDetails pd : result.getProductDetailsList()) {
                    JSObject item = new JSObject();
                    item.put("productId", pd.getProductId());
                    item.put("title", pd.getTitle());
                    String formattedPrice = "";
                    List<ProductDetails.OneTimePurchaseOfferDetails> offers =
                            pd.getOneTimePurchaseOfferDetailsList();
                    if (offers != null && !offers.isEmpty()) {
                        formattedPrice = offers.get(0).getFormattedPrice();
                    }
                    item.put("price", formattedPrice);
                    item.put("owned", false);
                    out.put(item);
                }
            }
            JSObject ret = new JSObject();
            ret.put("products", out);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void purchaseProduct(PluginCall call) {
        String productId = call.getString("productId");
        if (productId == null || productId.isEmpty()) {
            call.reject("Missing productId");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(
                        QueryProductDetailsParams.Product.newBuilder()
                                .setProductId(productId)
                                .setProductType(BillingClient.ProductType.INAPP)
                                .build()
                ))
                .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, result) -> {
            if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK
                    || result.getProductDetailsList().isEmpty()) {
                JSObject ret = new JSObject();
                ret.put("purchased", false);
                ret.put("productId", productId);
                call.resolve(ret);
                return;
            }

            ProductDetails pd = result.getProductDetailsList().get(0);
            BillingFlowParams.ProductDetailsParams.Builder pdParams =
                    BillingFlowParams.ProductDetailsParams.newBuilder()
                            .setProductDetails(pd);

            List<ProductDetails.OneTimePurchaseOfferDetails> offers =
                    pd.getOneTimePurchaseOfferDetailsList();
            if (offers != null && !offers.isEmpty() && offers.get(0).getOfferToken() != null) {
                pdParams.setOfferToken(offers.get(0).getOfferToken());
            }

            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(pdParams.build()))
                    .build();

            pendingPurchaseCall = call;
            pendingPurchaseProductId = productId;

            activity.runOnUiThread(() -> {
                BillingResult launchRes = billingClient.launchBillingFlow(activity, flowParams);
                if (launchRes.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    if (pendingPurchaseCall != null) {
                        JSObject ret = new JSObject();
                        ret.put("purchased", false);
                        ret.put("productId", productId);
                        pendingPurchaseCall.resolve(ret);
                        pendingPurchaseCall = null;
                        pendingPurchaseProductId = null;
                    }
                }
            });
        });
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.INAPP)
                .build();

        billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
            JSArray owned = new JSArray();
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (Purchase p : purchases) {
                    if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        acknowledgeIfNeeded(p);
                        for (String pid : p.getProducts()) {
                            owned.put(pid);
                        }
                    }
                }
            }
            JSObject ret = new JSObject();
            ret.put("ownedProductIds", owned);
            call.resolve(ret);
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        boolean matchedPurchased = false;
        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    acknowledgeIfNeeded(p);
                    if (pendingPurchaseProductId != null
                            && p.getProducts().contains(pendingPurchaseProductId)) {
                        matchedPurchased = true;
                    }
                }
            }
        }
        if (pendingPurchaseCall != null) {
            JSObject ret = new JSObject();
            ret.put("purchased", matchedPurchased);
            ret.put("productId", pendingPurchaseProductId != null ? pendingPurchaseProductId : "");
            pendingPurchaseCall.resolve(ret);
            pendingPurchaseCall = null;
            pendingPurchaseProductId = null;
        }
    }

    private void acknowledgeExistingPurchases() {
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.INAPP)
                .build();
        billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (Purchase p : purchases) {
                    if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        acknowledgeIfNeeded(p);
                    }
                }
            }
        });
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (purchase.isAcknowledged()) return;
        AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.getPurchaseToken())
                .build();
        billingClient.acknowledgePurchase(ackParams, result -> {
            // Acknowledged cleanly
        });
    }
}
